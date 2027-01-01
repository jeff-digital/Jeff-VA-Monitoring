import { research } from '../../functions/api/research.js';
import {fileStorage} from '../../functions/api/files.js';
import {startFileMigration} from '../../functions/api/file-migration.js';
let migrationStarted=false;
import { passwordLogin, loginActivity } from '../../functions/api/login-activity.js';
import { getResearchUsage } from '../../functions/api/research-usage.js';
import { automaticBackupReceipt } from '../../functions/api/backup-download.js';
import { onRequestGet as news, onRequestGetUsage as newsUsage } from '../../functions/api/news.js';
import { onRequestGet as tools } from '../../functions/api/tools.js';
import { refreshGmail } from '../../functions/api/gmail-refresh.js';
import { classifyClientEmail } from '../../functions/api/email-classify.js';
import { sendFollowUp } from '../../functions/api/follow-up-send.js';
import { backgroundFollowUps } from '../../functions/api/background-follow-ups.js';
import { workspaceApi, workspaceOnboarding } from '../../functions/api/workspace.js';
import { reviewApplicationProgress } from '../../functions/api/application-progress.js';
import {invoiceMailPreferences} from '../../functions/api/invoice-mail.js';
import { invoiceDraftStatus, runInvoiceDrafts } from '../../functions/api/invoice-check.js';
export { FollowUpDelivery } from '../../functions/api/follow-up-send.js';

const reply = (error, status) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });
const sessionFailure = (expired = false) => Response.json({
  error: expired ? 'The dashboard session needs renewal. AI will retry after refreshing it.'
    : 'Session verification is temporarily unavailable. AI will retry; saved emails remain available.',
  code: expired ? 'SESSION_REFRESH_REQUIRED' : 'AUTH_VERIFICATION_UNAVAILABLE', retryAfter: 30
}, { status: expired ? 401 : 503, headers: { 'cache-control': 'no-store' } });

export default {
  async scheduled(controller, env, ctx) {
    // Deliberately draft-only: no follow-up, Gmail or email-delivery function.
    ctx.waitUntil(runInvoiceDrafts(env,new Date(controller.scheduledTime).toISOString()).then(result => {
      if(result.failed) console.warn('Invoice draft check needs review:',result.failed);
    }));
  },
  async fetch(request, env, ctx) {
    if(env.WORKSPACE_FILES && !migrationStarted && ctx.waitUntil){migrationStarted=true;ctx.waitUntil(startFileMigration(env).catch(()=>{migrationStarted=false;}));}
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (path === '/api/auth/login') return passwordLogin(request, env);
    if (path === '/api/onboarding') {
      try { return await workspaceOnboarding(request, env); }
      catch { return reply('Onboarding is temporarily unavailable.', 503); }
    }
    const isLoginActivity = path === '/api/auth/activity';
    const isFiles = path === '/api/files';
    const isWorkspaceOnboarding = path === '/api/workspace/onboarding';
    const isWorkspace = path === '/api/workspace' || isWorkspaceOnboarding;
    const handler = path === '/api/news' ? news : path === '/api/news/usage' ? newsUsage : path === '/api/tools' ? tools : null;
    const isGmailRefresh = path === '/api/gmail/refresh';
    const isEmailClassification = path === '/api/email/classify';
    const isFollowUp = path === '/api/follow-up/delivery';
    const isBackgroundFollowUp = path === '/api/follow-up/background';
    const isBackupReceipt = path === '/api/backup/download';
    const isResearch = path === '/api/research';
    const isResearchUsage = path === '/api/research/usage';
    const isProgressReview = path === '/api/application-progress';
    const isInvoiceDraftStatus = path === '/api/invoice-check';
    if (!handler && !isFiles && !isWorkspace && !isLoginActivity && !isGmailRefresh && !isEmailClassification && !isFollowUp && !isBackgroundFollowUp && !isProgressReview && !isBackupReceipt && !isResearch && !isResearchUsage && !isInvoiceDraftStatus) return reply('Endpoint not found.', 404);
    if (isFiles ? !['GET','PUT','DELETE'].includes(request.method) : isWorkspace ? (isWorkspaceOnboarding ? request.method !== 'POST' : !['GET', 'PATCH', 'DELETE'].includes(request.method)) : isBackgroundFollowUp ? !['GET', 'POST', 'DELETE'].includes(request.method) : (isLoginActivity || isInvoiceDraftStatus) ? !['GET', 'POST'].includes(request.method) : request.method !== (isGmailRefresh || isEmailClassification || isFollowUp || isProgressReview || isBackupReceipt || isResearch ? 'POST' : 'GET')) return reply('Method not allowed.', 405);
    const authorization = request.headers.get('authorization') || '';
    if (!/^Bearer \S+$/.test(authorization)) return reply('Sign in to continue.', 401);
    let verified = false;
    try {
      const auth = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
        headers: { authorization, apikey: env.SUPABASE_PUBLISHABLE_KEY },
        signal: AbortSignal.timeout(8000)
      });
      if (!auth.ok) return sessionFailure(auth.status === 401 || auth.status === 403);
      const user = await auth.json();
      if (!user.id) return sessionFailure(true);
      verified = true;
      if (isInvoiceDraftStatus) return request.method==='POST' || new URL(request.url).searchParams.has('clientId') ? await invoiceMailPreferences(request,env,user) : invoiceDraftStatus(request, env);
      if (isFiles) return await fileStorage(request, env, user);
      if (isWorkspaceOnboarding) return await workspaceOnboarding(request, env, user);
      if (isWorkspace) return await workspaceApi(request, env, user);
      if (isLoginActivity) return loginActivity(request, env, user);
      if (isResearchUsage) return getResearchUsage(request, env, user);
      if (isResearch) return research(request, env, user);
      if (isBackupReceipt) return automaticBackupReceipt(request, env, user);
      if (isGmailRefresh) return refreshGmail(request, env);
      if (isEmailClassification) return classifyClientEmail(request, env, user);
      if (isFollowUp) return sendFollowUp(request, env, user);
      if (isBackgroundFollowUp) return await backgroundFollowUps(request, env, user);
      if (isProgressReview) return reviewApplicationProgress(request, env, user);
      const response = await handler({ request, env, caches: globalThis.caches, waitUntil: promise => ctx.waitUntil(promise) });
      // Internal provider caching is shared only after authentication; browsers must revalidate.
      const headers = new Headers(response.headers);
      headers.set('cache-control', 'private, no-store');
      headers.set('x-content-type-options', 'nosniff');
      return new Response(response.body, { status: response.status, headers });
    } catch {
      if (!verified) return sessionFailure(false);
      return reply('The service is temporarily unavailable. Please try again later.', 503);
    }
  }
};
