'use strict';
'require view';
'require form';
'require uci';
'require view.radioproxy.common as common';

/*
 * Radio Proxy settings: config radioproxy 'general' in /etc/config/radioproxy.
 * Defaults are shown as placeholders and options are written only when changed.
 * Copyright (C) 2026 Rob White <rob@blue-wave.net>
 * SPDX-License-Identifier: GPL-2.0-only
 */

return view.extend({
	load: function() {
		return uci.load('radioproxy');
	},

	intValue: function(s, tab, name, title, descr, dflt, min, max) {
		var o = s.taboption(tab, form.Value, name, title, descr);
		o.datatype = 'range(%d,%d)'.format(min, max);
		o.placeholder = String(dflt);
		o.rmempty = true;
		return o;
	},

	listDefault: function(o, dflt) {
		o.default = dflt;
		o.write = function(section_id, value) {
			if (value === dflt) {
				if (this.cfgvalue(section_id) != null) {
					return this.remove(section_id);
				}
				return;
			}
			return form.ListValue.prototype.write.apply(this, [ section_id, value ]);
		};
		return o;
	},

	render: function() {
		var m = new form.Map('radioproxy', _('Radio Proxy Settings'),
			_('Configure the radioproxy daemon. Defaults are shown as placeholders; Save & Apply reloads the service.'));

		var port = uci.get('radioproxy', 'general', 'port') || '2469';
		var playerUrl = common.playerUrl(port);

		var s = m.section(form.NamedSection, 'general', 'radioproxy', _('General Configuration'));
		s.anonymous = false;
		s.addremove = false;

		s.tab('general', _('General'));
		s.tab('cascade', _('Cascade / Parent'));
		s.tab('ui', _('Web UI'));
		s.tab('logging', _('Logging'));

		var o;

		/* --- General --- */
		o = s.taboption('general', form.Flag, 'enabled', _('Enabled'),
			_('Start radioproxy on boot.'));
		o.default = '1';
		o.rmempty = false;

		this.intValue(s, 'general', 'port', _('HTTP Port'),
			_('TCP port for the embedded web player, streams, and /status (default 2469).'), 2469, 1, 65535);

		o = s.taboption('general', form.Value, 'bind', _('Bind Interface or IP'),
			_('Logical interface (e.g. lan), "all", or a literal IPv4 address.'));
		o.placeholder = 'lan';
		o.rmempty = true;

		o = s.taboption('general', form.Value, 'hostname', _('Local Hostname'),
			_('Optional local hostname published via dnsmasq (e.g. radio.lan).'));
		o.placeholder = 'radio.lan';
		o.rmempty = true;

		this.intValue(s, 'general', 'max_clients', _('Max Listeners'),
			_('Maximum simultaneous stream listeners (leave blank for auto-sizing by RAM).'), 32, 1, 1024);

		this.intValue(s, 'general', 'idle_timeout', _('Idle Timeout (s)'),
			_('Keep upstream open for this many seconds after the last listener leaves.'), 30, 0, 3600);

		this.intValue(s, 'general', 'ring_buffer_kb', _('Ring Buffer (KiB)'),
			_('Per-active-stream audio ring buffer in KiB (leave blank for auto-sizing).'), 256, 16, 4096);

		this.intValue(s, 'general', 'burst_kb', _('Initial Burst (KiB)'),
			_('Buffered audio sent immediately to a newly connected listener.'), 32, 0, 512);

		this.intValue(s, 'general', 'client_timeout', _('Client Timeout (s)'),
			_('Evict a listener that makes no progress for this many seconds.'), 20, 2, 300);

		this.intValue(s, 'general', 'connect_timeout', _('Upstream Connect Timeout (s)'),
			_('Seconds to wait for upstream connection.'), 10, 1, 60);

		this.intValue(s, 'general', 'stall_timeout', _('Upstream Stall Timeout (s)'),
			_('Seconds without upstream data before reconnect or fallback.'), 15, 2, 120);

		this.intValue(s, 'general', 'reconnect_max', _('Max Reconnect Backoff (s)'),
			_('Upper bound for exponential reconnect backoff.'), 30, 1, 300);

		o = s.taboption('general', form.Flag, 'tls_verify', _('Verify Upstream TLS'),
			_('Verify HTTPS certificates using the system CA bundle.'));
		o.default = '1';

		/* --- Cascade / Parent --- */
		o = s.taboption('cascade', form.Value, 'parent', _('Parent Proxy URL'),
			_('Base URL of an upstream portal radioproxy (e.g. http://192.168.1.1:2469). Leave blank on a portal.'));
		o.placeholder = 'http://192.168.1.1:2469';
		o.rmempty = true;

		o = s.taboption('cascade', form.Flag, 'parent_mirror', _('Mirror Parent Stations'),
			_('Automatically mirror the parent station list from its /status endpoint.'));
		o.default = '1';

		this.intValue(s, 'cascade', 'parent_refresh', _('Parent Poll Interval (s)'),
			_('Seconds between parent /status refreshes.'), 60, 1, 3600);

		o = s.taboption('cascade', form.ListValue, 'parent_fallback', _('Parent Unreachable Action'),
			_('Behaviour when the parent proxy cannot be reached.'));
		o.value('direct', _('Direct fallback (use local stream URLs if configured)'));
		o.value('none', _('None (return 503 until parent recovers)'));
		this.listDefault(o, 'direct');

		this.intValue(s, 'cascade', 'max_hops', _('Max Cascade Hops'),
			_('Loop guard limit for X-Radioproxy-Hops.'), 4, 1, 16);

		/* --- Web UI --- */
		o = s.taboption('ui', form.Value, 'ui_title', _('Player Title'));
		o.placeholder = 'Radio Caroline Player';
		o.rmempty = true;

		o = s.taboption('ui', form.Value, 'ui_kicker', _('Masthead Kicker'));
		o.placeholder = 'OnboardWiFi · Live streams';
		o.rmempty = true;

		o = s.taboption('ui', form.Value, 'ui_footer', _('Footer Text'));
		o.placeholder = 'OnboardWiFi: By BlueWave.';
		o.rmempty = true;

		o = s.taboption('ui', form.Value, 'ui_default_stream', _('Default Station ID'));
		o.placeholder = 'north';
		o.rmempty = true;

		o = s.taboption('ui', form.Value, 'ui_clock_tz', _('Clock Timezone'));
		o.placeholder = 'Europe/London';
		o.rmempty = true;

		o = s.taboption('ui', form.Value, 'www_root', _('Web UI Directory'));
		o.placeholder = '/usr/share/radioproxy/www';
		o.rmempty = true;

		o = s.taboption('ui', form.Flag, 'status_show_urls', _('Expose Upstream URLs in /status'),
			_('Off by default so upstream credentials never appear in /status.'));
		o.default = '0';

		/* --- Logging --- */
		o = s.taboption('logging', form.Flag, 'log_listeners', _('Log Listener Sessions'),
			_('Write one line per listening session to radioproxy_log.log (does not spam syslog).'));
		o.default = '1';

		o = s.taboption('logging', form.ListValue, 'debuglevel', _('Debug Level'));
		o.value('0', _('0 - Errors only'));
		o.value('1', _('1 - Notices (default)'));
		o.value('2', _('2 - Info (log file only)'));
		o.value('3', _('3 - Debug (log file only)'));
		this.listDefault(o, '1');

		o = s.taboption('logging', form.Value, 'log_mountpoint', _('Log Mountpoint'));
		o.placeholder = '/tmp';
		o.rmempty = true;

		this.intValue(s, 'logging', 'max_log_entries', _('Max Log Entries'),
			_('Maximum lines kept in radioproxy_log.log before trimming.'), 500, 50, 10000);

		return m.render().then(function(el) {
			var linkBar = E('div', { 'style': 'margin: 0.5em 0 1em;' }, [
				E('a', { 'class': 'btn cbi-button cbi-button-action', 'href': playerUrl, 'target': '_blank' }, [
					_('Open Radio Player') + ' (' + playerUrl + ')'
				])
			]);
			return E('div', {}, [ linkBar, el, common.footer() ]);
		});
	}
});
