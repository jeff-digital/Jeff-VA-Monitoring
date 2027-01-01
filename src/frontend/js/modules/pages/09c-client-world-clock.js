  const CLIENT_WORLD_CLOCKS = [
    ['United States', 'New York', 'America/New_York'],
    ['Canada', 'Toronto', 'America/Toronto'],
    ['Australia', 'Sydney', 'Australia/Sydney'],
    ['United Kingdom', 'London', 'Europe/London']
  ].map(([country, city, zone]) => ({ country, city, zone }));
  // Country/zone entries from the public-domain IANA tzdb zone.tab, bundled locally.
  const worldClockCountryNames = new Intl.DisplayNames(['en'], { type: 'region' });
  const worldClockFeaturedZones = new Set(CLIENT_WORLD_CLOCKS.map(clock => clock.zone));
  const WORLD_CLOCK_LOCATIONS = [
    ["AD","Andorra","Europe/Andorra"],
    ["AE","Dubai","Asia/Dubai"],
    ["AF","Kabul","Asia/Kabul"],
    ["AG","Antigua","America/Antigua"],
    ["AI","Anguilla","America/Anguilla"],
    ["AL","Tirane","Europe/Tirane"],
    ["AM","Yerevan","Asia/Yerevan"],
    ["AO","Luanda","Africa/Luanda"],
    ["AQ","McMurdo","Antarctica/McMurdo"],
    ["AQ","Casey","Antarctica/Casey"],
    ["AQ","Davis","Antarctica/Davis"],
    ["AQ","DumontDUrville","Antarctica/DumontDUrville"],
    ["AQ","Mawson","Antarctica/Mawson"],
    ["AQ","Palmer","Antarctica/Palmer"],
    ["AQ","Rothera","Antarctica/Rothera"],
    ["AQ","Syowa","Antarctica/Syowa"],
    ["AQ","Troll","Antarctica/Troll"],
    ["AQ","Vostok","Antarctica/Vostok"],
    ["AR","Argentina / Buenos Aires","America/Argentina/Buenos_Aires"],
    ["AR","Argentina / Cordoba","America/Argentina/Cordoba"],
    ["AR","Argentina / Salta","America/Argentina/Salta"],
    ["AR","Argentina / Jujuy","America/Argentina/Jujuy"],
    ["AR","Argentina / Tucuman","America/Argentina/Tucuman"],
    ["AR","Argentina / Catamarca","America/Argentina/Catamarca"],
    ["AR","Argentina / La Rioja","America/Argentina/La_Rioja"],
    ["AR","Argentina / San Juan","America/Argentina/San_Juan"],
    ["AR","Argentina / Mendoza","America/Argentina/Mendoza"],
    ["AR","Argentina / San Luis","America/Argentina/San_Luis"],
    ["AR","Argentina / Rio Gallegos","America/Argentina/Rio_Gallegos"],
    ["AR","Argentina / Ushuaia","America/Argentina/Ushuaia"],
    ["AS","Pago Pago","Pacific/Pago_Pago"],
    ["AT","Vienna","Europe/Vienna"],
    ["AU","Lord Howe","Australia/Lord_Howe"],
    ["AU","Macquarie","Antarctica/Macquarie"],
    ["AU","Hobart","Australia/Hobart"],
    ["AU","Melbourne","Australia/Melbourne"],
    ["AU","Sydney","Australia/Sydney"],
    ["AU","Broken Hill","Australia/Broken_Hill"],
    ["AU","Brisbane","Australia/Brisbane"],
    ["AU","Lindeman","Australia/Lindeman"],
    ["AU","Adelaide","Australia/Adelaide"],
    ["AU","Darwin","Australia/Darwin"],
    ["AU","Perth","Australia/Perth"],
    ["AU","Eucla","Australia/Eucla"],
    ["AW","Aruba","America/Aruba"],
    ["AX","Mariehamn","Europe/Mariehamn"],
    ["AZ","Baku","Asia/Baku"],
    ["BA","Sarajevo","Europe/Sarajevo"],
    ["BB","Barbados","America/Barbados"],
    ["BD","Dhaka","Asia/Dhaka"],
    ["BE","Brussels","Europe/Brussels"],
    ["BF","Ouagadougou","Africa/Ouagadougou"],
    ["BG","Sofia","Europe/Sofia"],
    ["BH","Bahrain","Asia/Bahrain"],
    ["BI","Bujumbura","Africa/Bujumbura"],
    ["BJ","Porto-Novo","Africa/Porto-Novo"],
    ["BL","St Barthelemy","America/St_Barthelemy"],
    ["BM","Bermuda","Atlantic/Bermuda"],
    ["BN","Brunei","Asia/Brunei"],
    ["BO","La Paz","America/La_Paz"],
    ["BQ","Kralendijk","America/Kralendijk"],
    ["BR","Noronha","America/Noronha"],
    ["BR","Belem","America/Belem"],
    ["BR","Fortaleza","America/Fortaleza"],
    ["BR","Recife","America/Recife"],
    ["BR","Araguaina","America/Araguaina"],
    ["BR","Maceio","America/Maceio"],
    ["BR","Bahia","America/Bahia"],
    ["BR","Sao Paulo","America/Sao_Paulo"],
    ["BR","Campo Grande","America/Campo_Grande"],
    ["BR","Cuiaba","America/Cuiaba"],
    ["BR","Santarem","America/Santarem"],
    ["BR","Porto Velho","America/Porto_Velho"],
    ["BR","Boa Vista","America/Boa_Vista"],
    ["BR","Manaus","America/Manaus"],
    ["BR","Eirunepe","America/Eirunepe"],
    ["BR","Rio Branco","America/Rio_Branco"],
    ["BS","Nassau","America/Nassau"],
    ["BT","Thimphu","Asia/Thimphu"],
    ["BW","Gaborone","Africa/Gaborone"],
    ["BY","Minsk","Europe/Minsk"],
    ["BZ","Belize","America/Belize"],
    ["CA","St Johns","America/St_Johns"],
    ["CA","Halifax","America/Halifax"],
    ["CA","Glace Bay","America/Glace_Bay"],
    ["CA","Moncton","America/Moncton"],
    ["CA","Goose Bay","America/Goose_Bay"],
    ["CA","Blanc-Sablon","America/Blanc-Sablon"],
    ["CA","Toronto","America/Toronto"],
    ["CA","Iqaluit","America/Iqaluit"],
    ["CA","Atikokan","America/Atikokan"],
    ["CA","Winnipeg","America/Winnipeg"],
    ["CA","Resolute","America/Resolute"],
    ["CA","Rankin Inlet","America/Rankin_Inlet"],
    ["CA","Regina","America/Regina"],
    ["CA","Swift Current","America/Swift_Current"],
    ["CA","Edmonton","America/Edmonton"],
    ["CA","Cambridge Bay","America/Cambridge_Bay"],
    ["CA","Inuvik","America/Inuvik"],
    ["CA","Vancouver","America/Vancouver"],
    ["CA","Creston","America/Creston"],
    ["CA","Dawson Creek","America/Dawson_Creek"],
    ["CA","Fort Nelson","America/Fort_Nelson"],
    ["CA","Whitehorse","America/Whitehorse"],
    ["CA","Dawson","America/Dawson"],
    ["CC","Cocos","Indian/Cocos"],
    ["CD","Kinshasa","Africa/Kinshasa"],
    ["CD","Lubumbashi","Africa/Lubumbashi"],
    ["CF","Bangui","Africa/Bangui"],
    ["CG","Brazzaville","Africa/Brazzaville"],
    ["CH","Zurich","Europe/Zurich"],
    ["CI","Abidjan","Africa/Abidjan"],
    ["CK","Rarotonga","Pacific/Rarotonga"],
    ["CL","Santiago","America/Santiago"],
    ["CL","Coyhaique","America/Coyhaique"],
    ["CL","Punta Arenas","America/Punta_Arenas"],
    ["CL","Easter","Pacific/Easter"],
    ["CM","Douala","Africa/Douala"],
    ["CN","Shanghai","Asia/Shanghai"],
    ["CN","Urumqi","Asia/Urumqi"],
    ["CO","Bogota","America/Bogota"],
    ["CR","Costa Rica","America/Costa_Rica"],
    ["CU","Havana","America/Havana"],
    ["CV","Cape Verde","Atlantic/Cape_Verde"],
    ["CW","Curacao","America/Curacao"],
    ["CX","Christmas","Indian/Christmas"],
    ["CY","Nicosia","Asia/Nicosia"],
    ["CY","Famagusta","Asia/Famagusta"],
    ["CZ","Prague","Europe/Prague"],
    ["DE","Berlin","Europe/Berlin"],
    ["DE","Busingen","Europe/Busingen"],
    ["DJ","Djibouti","Africa/Djibouti"],
    ["DK","Copenhagen","Europe/Copenhagen"],
    ["DM","Dominica","America/Dominica"],
    ["DO","Santo Domingo","America/Santo_Domingo"],
    ["DZ","Algiers","Africa/Algiers"],
    ["EC","Guayaquil","America/Guayaquil"],
    ["EC","Galapagos","Pacific/Galapagos"],
    ["EE","Tallinn","Europe/Tallinn"],
    ["EG","Cairo","Africa/Cairo"],
    ["EH","El Aaiun","Africa/El_Aaiun"],
    ["ER","Asmara","Africa/Asmara"],
    ["ES","Madrid","Europe/Madrid"],
    ["ES","Ceuta","Africa/Ceuta"],
    ["ES","Canary","Atlantic/Canary"],
    ["ET","Addis Ababa","Africa/Addis_Ababa"],
    ["FI","Helsinki","Europe/Helsinki"],
    ["FJ","Fiji","Pacific/Fiji"],
    ["FK","Stanley","Atlantic/Stanley"],
    ["FM","Chuuk","Pacific/Chuuk"],
    ["FM","Pohnpei","Pacific/Pohnpei"],
    ["FM","Kosrae","Pacific/Kosrae"],
    ["FO","Faroe","Atlantic/Faroe"],
    ["FR","Paris","Europe/Paris"],
    ["GA","Libreville","Africa/Libreville"],
    ["GB","London","Europe/London"],
    ["GD","Grenada","America/Grenada"],
    ["GE","Tbilisi","Asia/Tbilisi"],
    ["GF","Cayenne","America/Cayenne"],
    ["GG","Guernsey","Europe/Guernsey"],
    ["GH","Accra","Africa/Accra"],
    ["GI","Gibraltar","Europe/Gibraltar"],
    ["GL","Nuuk","America/Nuuk"],
    ["GL","Danmarkshavn","America/Danmarkshavn"],
    ["GL","Scoresbysund","America/Scoresbysund"],
    ["GL","Thule","America/Thule"],
    ["GM","Banjul","Africa/Banjul"],
    ["GN","Conakry","Africa/Conakry"],
    ["GP","Guadeloupe","America/Guadeloupe"],
    ["GQ","Malabo","Africa/Malabo"],
    ["GR","Athens","Europe/Athens"],
    ["GS","South Georgia","Atlantic/South_Georgia"],
    ["GT","Guatemala","America/Guatemala"],
    ["GU","Guam","Pacific/Guam"],
    ["GW","Bissau","Africa/Bissau"],
    ["GY","Guyana","America/Guyana"],
    ["HK","Hong Kong","Asia/Hong_Kong"],
    ["HN","Tegucigalpa","America/Tegucigalpa"],
    ["HR","Zagreb","Europe/Zagreb"],
    ["HT","Port-au-Prince","America/Port-au-Prince"],
    ["HU","Budapest","Europe/Budapest"],
    ["ID","Jakarta","Asia/Jakarta"],
    ["ID","Pontianak","Asia/Pontianak"],
    ["ID","Makassar","Asia/Makassar"],
    ["ID","Jayapura","Asia/Jayapura"],
    ["IE","Dublin","Europe/Dublin"],
    ["IL","Jerusalem","Asia/Jerusalem"],
    ["IM","Isle of Man","Europe/Isle_of_Man"],
    ["IN","Kolkata","Asia/Kolkata"],
    ["IO","Chagos","Indian/Chagos"],
    ["IQ","Baghdad","Asia/Baghdad"],
    ["IR","Tehran","Asia/Tehran"],
    ["IS","Reykjavik","Atlantic/Reykjavik"],
    ["IT","Rome","Europe/Rome"],
    ["JE","Jersey","Europe/Jersey"],
    ["JM","Jamaica","America/Jamaica"],
    ["JO","Amman","Asia/Amman"],
    ["JP","Tokyo","Asia/Tokyo"],
    ["KE","Nairobi","Africa/Nairobi"],
    ["KG","Bishkek","Asia/Bishkek"],
    ["KH","Phnom Penh","Asia/Phnom_Penh"],
    ["KI","Tarawa","Pacific/Tarawa"],
    ["KI","Kanton","Pacific/Kanton"],
    ["KI","Kiritimati","Pacific/Kiritimati"],
    ["KM","Comoro","Indian/Comoro"],
    ["KN","St Kitts","America/St_Kitts"],
    ["KP","Pyongyang","Asia/Pyongyang"],
    ["KR","Seoul","Asia/Seoul"],
    ["KW","Kuwait","Asia/Kuwait"],
    ["KY","Cayman","America/Cayman"],
    ["KZ","Almaty","Asia/Almaty"],
    ["KZ","Qyzylorda","Asia/Qyzylorda"],
    ["KZ","Qostanay","Asia/Qostanay"],
    ["KZ","Aqtobe","Asia/Aqtobe"],
    ["KZ","Aqtau","Asia/Aqtau"],
    ["KZ","Atyrau","Asia/Atyrau"],
    ["KZ","Oral","Asia/Oral"],
    ["LA","Vientiane","Asia/Vientiane"],
    ["LB","Beirut","Asia/Beirut"],
    ["LC","St Lucia","America/St_Lucia"],
    ["LI","Vaduz","Europe/Vaduz"],
    ["LK","Colombo","Asia/Colombo"],
    ["LR","Monrovia","Africa/Monrovia"],
    ["LS","Maseru","Africa/Maseru"],
    ["LT","Vilnius","Europe/Vilnius"],
    ["LU","Luxembourg","Europe/Luxembourg"],
    ["LV","Riga","Europe/Riga"],
    ["LY","Tripoli","Africa/Tripoli"],
    ["MA","Casablanca","Africa/Casablanca"],
    ["MC","Monaco","Europe/Monaco"],
    ["MD","Chisinau","Europe/Chisinau"],
    ["ME","Podgorica","Europe/Podgorica"],
    ["MF","Marigot","America/Marigot"],
    ["MG","Antananarivo","Indian/Antananarivo"],
    ["MH","Majuro","Pacific/Majuro"],
    ["MH","Kwajalein","Pacific/Kwajalein"],
    ["MK","Skopje","Europe/Skopje"],
    ["ML","Bamako","Africa/Bamako"],
    ["MM","Yangon","Asia/Yangon"],
    ["MN","Ulaanbaatar","Asia/Ulaanbaatar"],
    ["MN","Hovd","Asia/Hovd"],
    ["MO","Macau","Asia/Macau"],
    ["MP","Saipan","Pacific/Saipan"],
    ["MQ","Martinique","America/Martinique"],
    ["MR","Nouakchott","Africa/Nouakchott"],
    ["MS","Montserrat","America/Montserrat"],
    ["MT","Malta","Europe/Malta"],
    ["MU","Mauritius","Indian/Mauritius"],
    ["MV","Maldives","Indian/Maldives"],
    ["MW","Blantyre","Africa/Blantyre"],
    ["MX","Mexico City","America/Mexico_City"],
    ["MX","Cancun","America/Cancun"],
    ["MX","Merida","America/Merida"],
    ["MX","Monterrey","America/Monterrey"],
    ["MX","Matamoros","America/Matamoros"],
    ["MX","Chihuahua","America/Chihuahua"],
    ["MX","Ciudad Juarez","America/Ciudad_Juarez"],
    ["MX","Ojinaga","America/Ojinaga"],
    ["MX","Mazatlan","America/Mazatlan"],
    ["MX","Bahia Banderas","America/Bahia_Banderas"],
    ["MX","Hermosillo","America/Hermosillo"],
    ["MX","Tijuana","America/Tijuana"],
    ["MY","Kuala Lumpur","Asia/Kuala_Lumpur"],
    ["MY","Kuching","Asia/Kuching"],
    ["MZ","Maputo","Africa/Maputo"],
    ["NA","Windhoek","Africa/Windhoek"],
    ["NC","Noumea","Pacific/Noumea"],
    ["NE","Niamey","Africa/Niamey"],
    ["NF","Norfolk","Pacific/Norfolk"],
    ["NG","Lagos","Africa/Lagos"],
    ["NI","Managua","America/Managua"],
    ["NL","Amsterdam","Europe/Amsterdam"],
    ["NO","Oslo","Europe/Oslo"],
    ["NP","Kathmandu","Asia/Kathmandu"],
    ["NR","Nauru","Pacific/Nauru"],
    ["NU","Niue","Pacific/Niue"],
    ["NZ","Auckland","Pacific/Auckland"],
    ["NZ","Chatham","Pacific/Chatham"],
    ["OM","Muscat","Asia/Muscat"],
    ["PA","Panama","America/Panama"],
    ["PE","Lima","America/Lima"],
    ["PF","Tahiti","Pacific/Tahiti"],
    ["PF","Marquesas","Pacific/Marquesas"],
    ["PF","Gambier","Pacific/Gambier"],
    ["PG","Port Moresby","Pacific/Port_Moresby"],
    ["PG","Bougainville","Pacific/Bougainville"],
    ["PH","Manila","Asia/Manila"],
    ["PK","Karachi","Asia/Karachi"],
    ["PL","Warsaw","Europe/Warsaw"],
    ["PM","Miquelon","America/Miquelon"],
    ["PN","Pitcairn","Pacific/Pitcairn"],
    ["PR","Puerto Rico","America/Puerto_Rico"],
    ["PS","Gaza","Asia/Gaza"],
    ["PS","Hebron","Asia/Hebron"],
    ["PT","Lisbon","Europe/Lisbon"],
    ["PT","Madeira","Atlantic/Madeira"],
    ["PT","Azores","Atlantic/Azores"],
    ["PW","Palau","Pacific/Palau"],
    ["PY","Asuncion","America/Asuncion"],
    ["QA","Qatar","Asia/Qatar"],
    ["RE","Reunion","Indian/Reunion"],
    ["RO","Bucharest","Europe/Bucharest"],
    ["RS","Belgrade","Europe/Belgrade"],
    ["RU","Kaliningrad","Europe/Kaliningrad"],
    ["RU","Moscow","Europe/Moscow"],
    ["UA","Simferopol","Europe/Simferopol"],
    ["RU","Kirov","Europe/Kirov"],
    ["RU","Volgograd","Europe/Volgograd"],
    ["RU","Astrakhan","Europe/Astrakhan"],
    ["RU","Saratov","Europe/Saratov"],
    ["RU","Ulyanovsk","Europe/Ulyanovsk"],
    ["RU","Samara","Europe/Samara"],
    ["RU","Yekaterinburg","Asia/Yekaterinburg"],
    ["RU","Omsk","Asia/Omsk"],
    ["RU","Novosibirsk","Asia/Novosibirsk"],
    ["RU","Barnaul","Asia/Barnaul"],
    ["RU","Tomsk","Asia/Tomsk"],
    ["RU","Novokuznetsk","Asia/Novokuznetsk"],
    ["RU","Krasnoyarsk","Asia/Krasnoyarsk"],
    ["RU","Irkutsk","Asia/Irkutsk"],
    ["RU","Chita","Asia/Chita"],
    ["RU","Yakutsk","Asia/Yakutsk"],
    ["RU","Khandyga","Asia/Khandyga"],
    ["RU","Vladivostok","Asia/Vladivostok"],
    ["RU","Ust-Nera","Asia/Ust-Nera"],
    ["RU","Magadan","Asia/Magadan"],
    ["RU","Sakhalin","Asia/Sakhalin"],
    ["RU","Srednekolymsk","Asia/Srednekolymsk"],
    ["RU","Kamchatka","Asia/Kamchatka"],
    ["RU","Anadyr","Asia/Anadyr"],
    ["RW","Kigali","Africa/Kigali"],
    ["SA","Riyadh","Asia/Riyadh"],
    ["SB","Guadalcanal","Pacific/Guadalcanal"],
    ["SC","Mahe","Indian/Mahe"],
    ["SD","Khartoum","Africa/Khartoum"],
    ["SE","Stockholm","Europe/Stockholm"],
    ["SG","Singapore","Asia/Singapore"],
    ["SH","St Helena","Atlantic/St_Helena"],
    ["SI","Ljubljana","Europe/Ljubljana"],
    ["SJ","Longyearbyen","Arctic/Longyearbyen"],
    ["SK","Bratislava","Europe/Bratislava"],
    ["SL","Freetown","Africa/Freetown"],
    ["SM","San Marino","Europe/San_Marino"],
    ["SN","Dakar","Africa/Dakar"],
    ["SO","Mogadishu","Africa/Mogadishu"],
    ["SR","Paramaribo","America/Paramaribo"],
    ["SS","Juba","Africa/Juba"],
    ["ST","Sao Tome","Africa/Sao_Tome"],
    ["SV","El Salvador","America/El_Salvador"],
    ["SX","Lower Princes","America/Lower_Princes"],
    ["SY","Damascus","Asia/Damascus"],
    ["SZ","Mbabane","Africa/Mbabane"],
    ["TC","Grand Turk","America/Grand_Turk"],
    ["TD","Ndjamena","Africa/Ndjamena"],
    ["TF","Kerguelen","Indian/Kerguelen"],
    ["TG","Lome","Africa/Lome"],
    ["TH","Bangkok","Asia/Bangkok"],
    ["TJ","Dushanbe","Asia/Dushanbe"],
    ["TK","Fakaofo","Pacific/Fakaofo"],
    ["TL","Dili","Asia/Dili"],
    ["TM","Ashgabat","Asia/Ashgabat"],
    ["TN","Tunis","Africa/Tunis"],
    ["TO","Tongatapu","Pacific/Tongatapu"],
    ["TR","Istanbul","Europe/Istanbul"],
    ["TT","Port of Spain","America/Port_of_Spain"],
    ["TV","Funafuti","Pacific/Funafuti"],
    ["TW","Taipei","Asia/Taipei"],
    ["TZ","Dar es Salaam","Africa/Dar_es_Salaam"],
    ["UA","Kyiv","Europe/Kyiv"],
    ["UG","Kampala","Africa/Kampala"],
    ["UM","Midway","Pacific/Midway"],
    ["UM","Wake","Pacific/Wake"],
    ["US","New York","America/New_York"],
    ["US","Detroit","America/Detroit"],
    ["US","Kentucky / Louisville","America/Kentucky/Louisville"],
    ["US","Kentucky / Monticello","America/Kentucky/Monticello"],
    ["US","Indiana / Indianapolis","America/Indiana/Indianapolis"],
    ["US","Indiana / Vincennes","America/Indiana/Vincennes"],
    ["US","Indiana / Winamac","America/Indiana/Winamac"],
    ["US","Indiana / Marengo","America/Indiana/Marengo"],
    ["US","Indiana / Petersburg","America/Indiana/Petersburg"],
    ["US","Indiana / Vevay","America/Indiana/Vevay"],
    ["US","Chicago","America/Chicago"],
    ["US","Indiana / Tell City","America/Indiana/Tell_City"],
    ["US","Indiana / Knox","America/Indiana/Knox"],
    ["US","Menominee","America/Menominee"],
    ["US","North Dakota / Center","America/North_Dakota/Center"],
    ["US","North Dakota / New Salem","America/North_Dakota/New_Salem"],
    ["US","North Dakota / Beulah","America/North_Dakota/Beulah"],
    ["US","Denver","America/Denver"],
    ["US","Boise","America/Boise"],
    ["US","Phoenix","America/Phoenix"],
    ["US","Los Angeles","America/Los_Angeles"],
    ["US","Anchorage","America/Anchorage"],
    ["US","Juneau","America/Juneau"],
    ["US","Sitka","America/Sitka"],
    ["US","Metlakatla","America/Metlakatla"],
    ["US","Yakutat","America/Yakutat"],
    ["US","Nome","America/Nome"],
    ["US","Adak","America/Adak"],
    ["US","Honolulu","Pacific/Honolulu"],
    ["UY","Montevideo","America/Montevideo"],
    ["UZ","Samarkand","Asia/Samarkand"],
    ["UZ","Tashkent","Asia/Tashkent"],
    ["VA","Vatican","Europe/Vatican"],
    ["VC","St Vincent","America/St_Vincent"],
    ["VE","Caracas","America/Caracas"],
    ["VG","Tortola","America/Tortola"],
    ["VI","St Thomas","America/St_Thomas"],
    ["VN","Ho Chi Minh","Asia/Ho_Chi_Minh"],
    ["VU","Efate","Pacific/Efate"],
    ["WF","Wallis","Pacific/Wallis"],
    ["WS","Apia","Pacific/Apia"],
    ["YE","Aden","Asia/Aden"],
    ["YT","Mayotte","Indian/Mayotte"],
    ["ZA","Johannesburg","Africa/Johannesburg"],
    ["ZM","Lusaka","Africa/Lusaka"],
    ["ZW","Harare","Africa/Harare"]
  ].map(([code, city, zone]) => ({ country: worldClockCountryNames.of(code), code, city, zone }))
    .filter(clock => {
      if (worldClockFeaturedZones.has(clock.zone)) return false;
      try { new Intl.DateTimeFormat('en', { timeZone: clock.zone }); return true; }
      catch { return false; } // Older browsers can lack the newest IANA zones.
    });
  const ALL_CLIENT_WORLD_CLOCKS = [...CLIENT_WORLD_CLOCKS, ...WORLD_CLOCK_LOCATIONS];
  const worldClockCountries = [...new Set(ALL_CLIENT_WORLD_CLOCKS.map(clock => clock.country))].sort();
  const countrySelect = $('#worldClockCountry');
  if (countrySelect) countrySelect.innerHTML = '<option value="">Featured clocks</option>' + worldClockCountries.map(country => `<option>${escapeHtml(country)}</option>`).join('');
  const worldClockFormatters = new Map();
  let worldClockTimer = null;

  function clientWorldClockTime(zone, now = new Date()) {
    if (!worldClockFormatters.has(zone)) worldClockFormatters.set(zone, {
      time: new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }),
      date: new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
      offset: new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' })
    });
    const formats = worldClockFormatters.get(zone);
    return { time: formats.time.format(now), date: formats.date.format(now), offset: formats.offset.formatToParts(now).find(part => part.type === 'timeZoneName')?.value || zone };
  }

  function filterClientWorldClocks(query = '', country = '') {
    const search = String(query).trim().toLowerCase();
    if (!search && !country) return CLIENT_WORLD_CLOCKS;
    return ALL_CLIENT_WORLD_CLOCKS.filter(clock => (!country || clock.country === country)
      && `${clock.country} ${clock.city} ${clock.zone} ${clock.code || ''}`.toLowerCase().includes(search));
  }

  function updateClientWorldClocks() {
    if (!$('#worldClockModal')?.open || document.hidden) return;
    const now = new Date();
    $('#worldClockLocalTime').textContent = `Your time: ${now.toLocaleString()} · ${Intl.DateTimeFormat().resolvedOptions().timeZone}`;
    $$('#worldClockGrid [data-world-clock-zone]').forEach(card => {
      const clock = clientWorldClockTime(card.dataset.worldClockZone, now);
      card.querySelector('time').textContent = clock.time;
      card.querySelector('time').dateTime = now.toISOString();
      card.querySelector('[data-world-clock-date]').textContent = clock.date;
      card.querySelector('[data-world-clock-offset]').textContent = clock.offset;
    });
  }

  function clientClockDetails(item) {
    const name = item.companyName || item.company || item.clientName || item.contact || 'Client';
    const ended = isContractEnded(item);
    const submitted = clientTimeZones.get(item.id);
    if (submitted) {
      try {
        clientWorldClockTime(submitted);
        return { name, ended, zone: submitted, source: 'Onboarding' };
      } catch { /* Ignore an invalid legacy submission and check the client record. */ }
    }
    const zone = followUpTimeZone(item);
    const saved = [item.clientTimeZone, item.timeZone, item.timezone].includes(zone);
    return { name, ended, zone, source: zone ? (saved ? 'Client record' : 'Estimated from location') : 'Choose a country and region' };
  }

  function renderClientClockList() {
    const filter = $('#worldClockClientFilter').value;
    const query = $('#worldClockSearch').value.trim().toLowerCase().replaceAll('_', ' ');
    const rows = hiredClients().map(item => ({ item, ...clientClockDetails(item) }))
      .filter(({ item, name, zone, ended }) => {
        if (filter === 'active' && !isActiveContract(item)) return false;
        if (filter === 'ended' && !ended) return false;
        if (filter === 'missing' && zone) return false;
        return [name, item.clientName, item.contact, item.location, zone].join(' ').replaceAll('_', ' ').toLowerCase().includes(query);
      }).sort((a,b) => a.name.localeCompare(b.name));
    $('#worldClockGrid').innerHTML = rows.map(({ item, name, zone, source, ended }) =>
      `<article class="client-clock-row" ${zone ? 'data-world-clock-zone="' + escapeHtml(zone) + '"' : ''}>
        <div><strong>${escapeHtml(name)}</strong><small>${ended ? 'Contract ended' : escapeHtml(item.contact || item.role || '')}</small></div>
        <div><strong>${escapeHtml(zone || 'Not set')}</strong><small>${source}</small></div>
        ${zone ? '<div class="client-clock-time"><time></time><small><span data-world-clock-date></span> · <span data-world-clock-offset></span></small></div>'
          : '<button class="button button-secondary" type="button" data-clock-location="' + escapeHtml(item.id) + '">Edit location</button>'}
      </article>`).join('') || '<p class="world-clock-empty">No matching clients. Try another filter or search.</p>';
    updateClientWorldClocks();
  }

  function selectClockView(clients) {
    $('#worldClockClients').setAttribute('aria-pressed', String(clients));
    $('#worldClockCities').setAttribute('aria-pressed', String(!clients));
    $('#worldClockCountry').hidden = clients;
    $('#worldClockClientFilter').hidden = !clients;
    $('#worldClockGrid').classList.toggle('client-clock-list', clients);
    $('#worldClockHelp').textContent = clients
      ? 'Client times use onboarding details first. Location estimates may differ from the client’s actual time zone.'
      : 'Search by city or country. Clocks adjust for daylight saving automatically.';
    const search = $('#worldClockSearch');
    search.value = '';
    search.placeholder = clients ? 'Search clients or time zones' : 'Search city or country';
    search.setAttribute('aria-label', search.placeholder);
    renderClientWorldClocks();
  }

  function renderClientWorldClocks() {
    if (!$('#worldClockClientFilter').hidden) return renderClientClockList();
    const clocks = filterClientWorldClocks($('#worldClockSearch').value, $('#worldClockCountry').value);
    $('#worldClockGrid').innerHTML = clocks.length ? clocks.map(clock => `<article class="world-clock-card" data-world-clock-zone="${escapeHtml(clock.zone)}"><div class="world-clock-card-heading"><strong>${escapeHtml(clock.city)}</strong><small>${escapeHtml(clock.country)}</small></div><time></time><span data-world-clock-date></span><small data-world-clock-offset></small></article>`).join('')
      : '<p class="world-clock-empty">No matching locations. Try a nearby major city or another country.</p>';
    updateClientWorldClocks();
  }

  function stopClientWorldClock() {
    if (worldClockTimer !== null) clearInterval(worldClockTimer);
    worldClockTimer = null;
  }

  function startClientWorldClock() {
    stopClientWorldClock();
    if (!$('#worldClockModal')?.open || document.hidden) return;
    updateClientWorldClocks();
    worldClockTimer = setInterval(updateClientWorldClocks, 1000);
  }

  $('#openClientWorldClock')?.addEventListener('click', () => {
    const dialog = $('#worldClockModal');
    $('#worldClockClientFilter').value = 'active';
    $('#worldClockCountry').value = '';
    selectClockView(true);
    if (!dialog.open) dialog.showModal();
    startClientWorldClock();
  });
  $('#worldClockClients').addEventListener('click', () => selectClockView(true));
  $('#worldClockCities').addEventListener('click', () => selectClockView(false));
  $('#worldClockClientFilter').addEventListener('change', renderClientWorldClocks);
  $('#worldClockGrid').addEventListener('click', event => {
    const button = event.target.closest('[data-clock-location]');
    if (!button) return;
    $('#worldClockModal').close();
    openClientModal(button.dataset.clockLocation, false, true, false, true);
    $('#clientCountry').focus();
  });
  $('#worldClockSearch')?.addEventListener('input', renderClientWorldClocks);
  $('#worldClockSearch')?.addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
  $('#worldClockCountry')?.addEventListener('change', renderClientWorldClocks);
  $('#worldClockModal')?.addEventListener('close', stopClientWorldClock);
  document.addEventListener('visibilitychange', () => document.hidden ? stopClientWorldClock() : startClientWorldClock());
