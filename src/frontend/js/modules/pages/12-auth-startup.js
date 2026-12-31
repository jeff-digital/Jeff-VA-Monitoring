  // Login screen, explicit logout, and application startup.
  const loginForm = $('#loginForm');
  const loginError = $('#loginError');
  const loginUsername = $('#loginUsername');
  const loginPassword = $('#loginPassword');
  const loginPasswordToggle = $('#loginPasswordToggle');
  function setPasswordVisible(visible) {
    loginPassword.type = visible ? 'text' : 'password';
    loginPasswordToggle.textContent = visible ? 'Hide' : 'Show';
    loginPasswordToggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  }
  loginPasswordToggle.addEventListener('click', () => setPasswordVisible(loginPassword.type === 'password'));
  loginForm.addEventListener('reset', () => setPasswordVisible(false));
  loginForm.addEventListener('input', () => { loginError.textContent = ''; });
  const loginSubmitButton = $('.login-submit', loginForm);
  const startupViews = $$('#workspaceShell > .content > .view');
  startupViews.forEach(view => { view.inert = true; });
  setAuthenticated(false);
  loginSubmitButton.disabled = true;
  $('#loginGoogleButton').disabled = true;
  $('#loginGoogleStatus').textContent = 'Checking for your saved session…';

  loginForm?.addEventListener('submit', async event => {
    event.preventDefault();
    event.stopPropagation();
    setPasswordVisible(false);
    const email = loginUsername.value.trim();
    if (!email || !loginUsername.validity.valid || !email.includes('.', email.lastIndexOf('@'))) {
      loginError.textContent = 'Enter a valid email address.';
      loginUsername.focus();
      return;
    }
    if (!loginPassword.value) {
      loginError.textContent = 'Enter your password.';
      loginPassword.focus();
      return;
    }
    const password = loginPassword.value;
    if (!supabaseConfigured()) {
      loginError.textContent = 'Sign-in is unavailable. Check the app configuration.';
      return;
    }
    loginError.textContent = '';
    activeAuthProvider = 'email';
    sessionStorage.setItem(AUTH_PROVIDER_SESSION_KEY, activeAuthProvider);
    setButtonLoading(loginSubmitButton, true);
    try {
      const client = requireSupabase();
      const loginResponse = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(25000) });
      const loginSession = await loginResponse.json().catch(() => null);
      if (!loginSession) throw new Error('Sign-in is temporarily unavailable. Please try again.');
      if (loginSession.code === 'invalid_credentials') throw new Error('Invalid login credentials');
      if (!loginResponse.ok) throw new Error(loginSession.error || 'Sign-in is temporarily unavailable.');
      const { data: authData, error } = await client.auth.setSession({ access_token: loginSession.access_token, refresh_token: loginSession.refresh_token });
      if (error) throw error;
      loginForm.reset();
      await initializeSupabaseForUser(authData.user, { recordSignIn: true, showOverview: true });
    } catch (error) {
      activeAuthProvider = null;
      sessionStorage.removeItem(AUTH_PROVIDER_SESSION_KEY);
      const message = error?.message?.trim() || '';
      if (/invalid login credentials/i.test(message)) {
        loginError.textContent = 'Incorrect email or password.';
      } else if (message.startsWith('Sign-in could not be completed. Check your email and password')) {
        loginError.textContent = 'Check your email and password.';
      } else {
        loginError.textContent = message || 'Check your connection and try again.';
      }
      loginPassword.value = '';
      loginPassword.focus();
    } finally {
      if (!currentUser) setButtonLoading(loginSubmitButton, false);
    }
  });
  $('#loginGoogleButton').addEventListener('click', loginWithGoogle);
  $('#sendPasswordResetLinkButton').addEventListener('click', async () => {
    const email = currentUser?.email;
    if (!email) {
      showActionResult({ title: 'Account email unavailable', message: 'Your account email could not be read. Check your account details and try again.', status: 'error' });
      return;
    }
    const button = $('#sendPasswordResetLinkButton');
    button.disabled = true;
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const { error } = await requireSupabase().auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      showActionResult({ title: 'Check your email', message: 'If password recovery is available for this address, a reset link has been sent.' });
    } catch (error) {
      console.error('Could not request password recovery:', error);
      showActionResult({ title: 'Could not send reset link', message: 'Check your connection and email recovery settings, then try again.', status: 'error' });
    } finally {
      button.disabled = false;
    }
  });
  $('#changePasswordForm').addEventListener('submit', async event => {
    if (event.submitter?.value === 'cancel') return;
    event.preventDefault();
    const password = $('#newPassword').value;
    const confirmation = $('#confirmNewPassword').value;
    const requiresCurrentPassword = !$('#currentPasswordField').hidden;
    const alreadyHasPassword = userHasPasswordIdentity();
    const currentPassword = $('#currentPassword').value;
    if (password.length < 8) {
      $('#changePasswordError').textContent = 'Use at least 8 characters for your new password.';
      $('#newPassword').focus();
      return;
    }
    if (requiresCurrentPassword && !currentPassword) {
      $('#changePasswordError').textContent = 'Enter your current password.';
      $('#currentPassword').focus();
      return;
    }
    if (password !== confirmation) {
      $('#changePasswordError').textContent = 'The passwords do not match.';
      $('#confirmNewPassword').focus();
      return;
    }
    const saveButton = $('#saveNewPasswordButton');
    saveButton.disabled = true;
    $('#changePasswordError').textContent = '';
    try {
      const attributes = { password };
      if (requiresCurrentPassword) attributes.current_password = currentPassword;
      const { data: updatedUser, error } = await requireSupabase().auth.updateUser(attributes);
      if (error) throw error;
      if (updatedUser.user) currentUser = updatedUser.user;
      $('#changePasswordForm').reset();
      setPasswordRecoveryMode(false);
      renderPasswordPage();
      showActionResult({
        title: alreadyHasPassword ? 'Password changed' : 'Password set',
        message: alreadyHasPassword
          ? 'Your account password has been updated.'
          : 'You can now sign in with your email and password.'
      });
    } catch (error) {
      console.error('Could not update account password:', error);
      $('#changePasswordError').textContent = 'Could not change the password. Check your current password and try again.';
    } finally {
      saveButton.disabled = false;
    }
  });
  async function signOutWorkspace({ scope = 'global' } = {}) {
    if(typeof browserDrafts!=='undefined')browserDrafts.signOut();
    startAuthTransition('Signing you out…', 'Ending your session securely.');
    clearGmailSession(currentUser?.id);
    updateLoginGoogleUI(false, '');
    updateGmailConnectionUI(false);
    setGmailStatus('Gmail ready — log in with Google to sync your inbox');
    if (currentUser?.id) sessionStorage.removeItem(`${WORKSPACE_READY_NOTICE_KEY}:${currentUser.id}`);
    try {
      if (supabaseClient) {
        const { error } = await supabaseClient.auth.signOut({ scope });
        if (error) throw error;
      }
    } catch (error) {
      console.error(error);
      try {
        if (supabaseClient && scope !== 'local') {
          const { error: localSignOutError } = await supabaseClient.auth.signOut({ scope: 'local' });
          if (localSignOutError) throw localSignOutError;
        }
      } catch (localSignOutError) {
        console.error('Could not clear the local Supabase session:', localSignOutError);
      } finally {
        // The sign-out request can fail while the workspace is unreachable.
        // Clear the remembered session so a reload still opens sign-in.
        if (rememberedSupabaseAuth) rememberedSupabaseAuth.storage.removeItem(rememberedSupabaseAuth.storageKey);
      }
    }
    currentUser = null;
    activeAuthProvider = null;
    sessionStorage.removeItem(AUTH_PROVIDER_SESSION_KEY);
    renderAccountAccess();
    if (appStateChannel && supabaseClient) {
      supabaseClient.removeChannel(appStateChannel);
      appStateChannel = null;
    }
    if (applyReminderTimer) {
      clearInterval(applyReminderTimer);
      applyReminderTimer = null;
    }
    stopNotificationRefreshTimer();
    stopSavedEmailAiChecks();
    dataReady = false;
    supabaseDataLoaded = false;
    workspaceStore.reset();
    data = emptyData();
    setAuthenticated(false);
    applicationDateFilter = '';
    $('#applicationDateFilter').value = applicationDateFilter;
    applicationDateSort = 'all';
    $('#applicationDateSort').value = 'all';
    renderAll();
    await finishWelcomeTransition();
    setButtonLoading(loginSubmitButton, false);
    $('#loginUsername').focus();
  }
  $('#logoutButton')?.addEventListener('click', () => void signOutWorkspace());

  applicationDateFilter = '';
  $('#applicationDateFilter').value = applicationDateFilter;
  applicationDateSort = 'all';
  $('#applicationDateSort').value = 'all';
  renderAll();
  window.addEventListener('online', renderAccountPage);
  window.addEventListener('offline', renderAccountPage);
  const initialView = appViewFromLocation() || 'dashboard';
  showView(initialView, { updateUrl: false });
  const legacyHashView = window.location.hash.slice(1);
  if (APP_VIEW_SET.has(legacyHashView)) {
    window.history.replaceState({ view: initialView }, document.title, appViewPath(initialView));
  }
  window.addEventListener('popstate', () => {
    showView(appViewFromLocation() || 'dashboard', { updateUrl: false });
  });
  // Restore the remembered session, including a Google callback or refresh.
  restoreSupabaseSession().catch(error => {
    console.error('Workspace startup failed:', error);
    loginError.textContent = 'Could not restore your session. Try signing in again.';
  }).finally(() => {
    startupViews.forEach(view => { view.inert = false; });
    $('#mainSidebar').inert = false;
    $('#workspaceShell > .content > .topbar').inert = false;
    document.body.classList.remove('workspace-starting');
    scheduleYearReview();
    $('#loginScreen').inert = false;
    $('#workspaceStartup').hidden = true;
    loginSubmitButton.disabled = Boolean(currentUser);
    initGmail();
  });
