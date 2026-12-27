'use strict';
'require baseclass';
'require rpc';

/*
 * Shared code of the luci-app-radioproxy views: ubus RPC calls, formatters,
 * player URL helper, and version footer.
 * Copyright (C) 2026 Rob White <rob@blue-wave.net>
 * SPDX-License-Identifier: GPL-2.0-only
 */

var version = '1.0.0_beta';

var callStatus = rpc.declare({
	object: 'radioproxy',
	method: 'status',
	expect: { '': {} }
});

var callStreams = rpc.declare({
	object: 'radioproxy',
	method: 'streams',
	expect: { '': {} }
});

var callListeners = rpc.declare({
	object: 'radioproxy',
	method: 'listeners',
	expect: { 'listeners': [] }
});

return baseclass.extend({
	version: version,

	getStatus: function() {
		return L.resolveDefault(callStatus(), null).then(function(st) {
			if (st == null || typeof(st) !== 'object' || st.radioproxy == null) {
				return null;
			}
			return st;
		});
	},

	getStreams: function() {
		return L.resolveDefault(callStreams(), null).then(function(st) {
			if (st == null || !Array.isArray(st.streams)) {
				return null;
			}
			return st.streams;
		});
	},

	getListeners: function() {
		return L.resolveDefault(callListeners(), null).then(function(list) {
			if (!Array.isArray(list)) {
				return [];
			}
			return list;
		});
	},

	text: function(v) {
		if (v == null || v === '') {
			return '-';
		}
		return String(v);
	},

	formatBytes: function(v) {
		var n = Number(v);
		var units = [ 'B', 'KiB', 'MiB', 'GiB', 'TiB' ];
		var i = 0;

		if (isNaN(n) || n < 0) {
			return '-';
		}
		while (n >= 1024 && i < units.length - 1) {
			n = n / 1024;
			i++;
		}
		return (i === 0 ? String(Math.round(n)) : n.toFixed(2)) + ' ' + units[i];
	},

	formatDuration: function(v) {
		var s = parseInt(v, 10);
		var out = [];

		if (isNaN(s) || s < 0) {
			return '-';
		}
		var d = Math.floor(s / 86400); s %= 86400;
		var h = Math.floor(s / 3600); s %= 3600;
		var m = Math.floor(s / 60); s %= 60;
		if (d > 0) out.push(d + 'd');
		if (h > 0) out.push(h + 'h');
		if (m > 0) out.push(m + 'm');
		out.push(s + 's');
		return out.join(' ');
	},

	formatLevel: function(fb) {
		if (!fb || typeof(fb) !== 'object') {
			return '-';
		}
		var db = typeof(fb.level_db) === 'number' ? fb.level_db.toFixed(1) + ' dB' : '-';
		var tag = fb.on_air ? _('on air') : _('off air');
		return db + ' (' + tag + ')';
	},

	playerUrl: function(port) {
		var host = (typeof(window) !== 'undefined' && window.location && window.location.hostname)
			? window.location.hostname : '192.168.1.1';
		var p = port || 2469;
		return 'http://' + host + ':' + p + '/';
	},

	footer: function() {
		return E('div', { 'style': 'margin-top:1.5em; font-size:0.85em; color:#666;' }, [
			'luci-app-radioproxy ' + version + ' · ',
			E('a', { 'href': 'https://github.com/openNDS/radioproxy', 'target': '_blank' }, [ 'openNDS/radioproxy' ])
		]);
	}
});
