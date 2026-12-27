'use strict';
'require view';
'require poll';
'require dom';
'require view.radioproxy.common as common';

/*
 * Radio Proxy status: live polling of ubus radioproxy status + listeners every 10s.
 * Copyright (C) 2026 Rob White <rob@blue-wave.net>
 * SPDX-License-Identifier: GPL-2.0-only
 */

return view.extend({
	load: function() {
		return Promise.all([
			common.getStatus(),
			common.getListeners()
		]);
	},

	renderTable: function(rows) {
		var trs = rows.map(function(r) {
			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td left', 'width': '33%' }, [ r[0] ]),
				E('td', { 'class': 'td left' }, [ r[1] ])
			]);
		});
		return E('table', { 'class': 'table' }, trs);
	},

	renderContent: function(st, listeners) {
		if (!st || !st.radioproxy) {
			return E('div', { 'class': 'alert-message warning' }, [
				_('radioproxy is not running or ubus is unreachable. Start the service or check Settings.')
			]);
		}

		var rp = st.radioproxy;
		var url = common.playerUrl(rp.port);
		var nodes = [];

		/* 1. Daemon overview */
		nodes.push(E('h3', {}, [ _('Daemon') ]));
		nodes.push(this.renderTable([
			[ _('Version'), common.text(rp.version) + ' (' + common.text(rp.package_version) + ', ' + common.text(rp.build_commit) + ')' ],
			[ _('Role'), common.text(rp.role) ],
			[ _('Uptime'), common.formatDuration(rp.uptime) ],
			[ _('Web Player'), E('a', { 'href': url, 'target': '_blank' }, [ url ]) ],
			[ _('Listeners'), String(rp.listeners || 0) + ' / ' + String(rp.max_clients || 0) ]
		]));

		/* 2. Parent cascade status (when CPE) */
		if (st.parent) {
			nodes.push(E('h3', {}, [ _('Parent Proxy (Cascade)') ]));
			nodes.push(this.renderTable([
				[ _('Parent URL'), common.text(st.parent.url) ],
				[ _('State'), common.text(st.parent.state) ],
				[ _('Station mirroring'), st.parent.mirrored ? _('Enabled') : _('Disabled') ],
				[ _('Last sync'), st.parent.last_sync ? new Date(st.parent.last_sync * 1000).toLocaleString() : '-' ]
			]));
		}

		/* 3. Per-stream table */
		nodes.push(E('h3', {}, [ _('Streams') ]));
		var streamRows = [
			E('tr', { 'class': 'tr table-titles' }, [
				E('th', { 'class': 'th' }, [ _('Station') ]),
				E('th', { 'class': 'th' }, [ _('State') ]),
				E('th', { 'class': 'th' }, [ _('Source') ]),
				E('th', { 'class': 'th' }, [ _('Now Playing') ]),
				E('th', { 'class': 'th' }, [ _('Bitrate') ]),
				E('th', { 'class': 'th' }, [ _('Listeners') ]),
				E('th', { 'class': 'th' }, [ _('Bytes In') ]),
				E('th', { 'class': 'th' }, [ _('Probe / Level') ])
			])
		];

		var streams = Array.isArray(st.streams) ? st.streams : [];
		if (streams.length === 0) {
			streamRows.push(E('tr', { 'class': 'tr placeholder' }, [
				E('td', { 'class': 'td', 'colspan': '8' }, [ _('No streams configured.') ])
			]));
		} else {
			streams.forEach(function(s) {
				var srcText = common.text(s.source);
				if (s.source === 'fallback' && s.source_label) {
					srcText += ' (' + s.source_label + ')';
				}
				streamRows.push(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td' }, [ common.text(s.name) + ' (' + common.text(s.id) + ')' ]),
					E('td', { 'class': 'td' }, [ common.text(s.state) ]),
					E('td', { 'class': 'td' }, [ srcText ]),
					E('td', { 'class': 'td' }, [ common.text(s.title) ]),
					E('td', { 'class': 'td' }, [ s.bitrate ? s.bitrate + ' kbps' : '-' ]),
					E('td', { 'class': 'td' }, [ String(s.listeners || 0) ]),
					E('td', { 'class': 'td' }, [ common.formatBytes(s.bytes_in) ]),
					E('td', { 'class': 'td' }, [ common.formatLevel(s.fallback) ])
				]));
			});
		}
		nodes.push(E('table', { 'class': 'table' }, streamRows));

		/* 4. Active listeners table */
		nodes.push(E('h3', {}, [ _('Active Listeners') ]));
		var listRows = [
			E('tr', { 'class': 'tr table-titles' }, [
				E('th', { 'class': 'th' }, [ _('Stream') ]),
				E('th', { 'class': 'th' }, [ _('Client') ]),
				E('th', { 'class': 'th' }, [ _('Duration') ]),
				E('th', { 'class': 'th' }, [ _('Bytes Sent') ])
			])
		];
		var list = Array.isArray(listeners) ? listeners : [];
		if (list.length === 0) {
			listRows.push(E('tr', { 'class': 'tr placeholder' }, [
				E('td', { 'class': 'td', 'colspan': '4' }, [ _('No active listeners.') ])
			]));
		} else {
			list.forEach(function(l) {
				listRows.push(E('tr', { 'class': 'tr' }, [
					E('td', { 'class': 'td' }, [ common.text(l.stream) ]),
					E('td', { 'class': 'td' }, [ common.text(l.client) ]),
					E('td', { 'class': 'td' }, [ common.formatDuration(l.duration) ]),
					E('td', { 'class': 'td' }, [ common.formatBytes(l.bytes_sent) ])
				]));
			});
		}
		nodes.push(E('table', { 'class': 'table' }, listRows));

		return E('div', {}, nodes);
	},

	render: function(data) {
		var self = this;
		var container = E('div', {}, [ this.renderContent(data[0], data[1]) ]);

		poll.add(function() {
			return Promise.all([
				common.getStatus(),
				common.getListeners()
			]).then(function(res) {
				dom.content(container, [ self.renderContent(res[0], res[1]) ]);
			});
		}, 10);

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, [ _('Radio Proxy Status') ]),
			E('div', { 'class': 'cbi-map-descr' }, [
				_('Live status from radioproxy over ubus, refreshed every 10 seconds.')
			]),
			container,
			common.footer()
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
