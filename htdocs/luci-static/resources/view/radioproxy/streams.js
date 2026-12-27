'use strict';
'require view';
'require form';
'require uci';
'require view.radioproxy.common as common';

/*
 * Radio Proxy streams: config stream '<id>' sections in /etc/config/radioproxy.
 * Copyright (C) 2026 Rob White <rob@blue-wave.net>
 * SPDX-License-Identifier: GPL-2.0-only
 */

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('radioproxy'),
			common.getStatus()
		]);
	},

	render: function(data) {
		var st = data[1];
		var m = new form.Map('radioproxy', _('Radio Proxy Streams'),
			_('Configure radio stations. The section name is the station ID used in /stream/<id> (lowercase letters, digits, - and _).'));

		var s = m.section(form.GridSection, 'stream', _('Configured Streams'));
		s.addremove = true;
		s.anonymous = false;
		s.sortable = false;

		var o;

		o = s.option(form.Flag, 'enabled', _('Enabled'));
		o.default = '1';
		o.editable = true;

		o = s.option(form.Value, 'order', _('Order'));
		o.datatype = 'integer';
		o.placeholder = '10';
		o.rmempty = true;

		o = s.option(form.Value, 'tab', _('Tab Label'));
		o.placeholder = 'North';
		o.rmempty = true;

		o = s.option(form.Value, 'name', _('Station Name'));
		o.placeholder = 'Radio Caroline North';
		o.rmempty = false;

		o = s.option(form.Value, 'url', _('Primary Stream URL'));
		o.placeholder = 'https://stream.radiocaroline.net/north/;stream.mp3';
		o.rmempty = true;

		o = s.option(form.Value, 'fallback_url', _('Fallback URL'));
		o.placeholder = 'https://stream.radiocaroline.net/rc128/;stream.mp3';
		o.modalonly = true;
		o.rmempty = true;

		o = s.option(form.ListValue, 'fallback_mode', _('Fallback Mode'));
		o.value('error', _('Error / stall / icy-name mismatch'));
		o.value('silence', _('Silence detection (MP3 peak level) + error'));
		o.default = 'error';
		o.modalonly = true;

		o = s.option(form.Value, 'fallback_label', _('Fallback Label'));
		o.placeholder = 'the Radio Caroline main channel';
		o.modalonly = true;
		o.rmempty = true;

		o = s.option(form.Value, 'expect_name', _('Expected icy-name'));
		o.placeholder = 'Radio Caroline North';
		o.modalonly = true;
		o.rmempty = true;

		o = s.option(form.Value, 'probe_interval', _('Probe Interval (s)'));
		o.datatype = 'range(1,3600)';
		o.placeholder = '300';
		o.modalonly = true;
		o.rmempty = true;

		o = s.option(form.Value, 'probe_seconds', _('Probe Sample (s)'));
		o.datatype = 'range(1,30)';
		o.placeholder = '4';
		o.modalonly = true;
		o.rmempty = true;

		o = s.option(form.Value, 'silence_threshold', _('Silence Threshold (dBFS)'));
		o.datatype = 'range(-96,0)';
		o.placeholder = '-40';
		o.modalonly = true;
		o.rmempty = true;

		o = s.option(form.Value, 'banner', _('Banner Filename'));
		o.placeholder = 'mvcaroline.webp';
		o.modalonly = true;
		o.rmempty = true;

		return m.render().then(function(el) {
			var parts = [ el ];

			if (st && st.parent && st.parent.mirrored && Array.isArray(st.streams) && st.streams.length > 0) {
				var rows = [
					E('tr', { 'class': 'tr table-titles' }, [
						E('th', { 'class': 'th' }, [ _('ID') ]),
						E('th', { 'class': 'th' }, [ _('Name') ]),
						E('th', { 'class': 'th' }, [ _('Source') ]),
						E('th', { 'class': 'th' }, [ _('State') ])
					])
				];
				st.streams.forEach(function(ms) {
					rows.push(E('tr', { 'class': 'tr' }, [
						E('td', { 'class': 'td' }, [ common.text(ms.id) ]),
						E('td', { 'class': 'td' }, [ common.text(ms.name) ]),
						E('td', { 'class': 'td' }, [ _('parent') ]),
						E('td', { 'class': 'td' }, [ common.text(ms.state) ])
					]));
				});
				parts.push(E('div', { 'class': 'cbi-section' }, [
					E('h3', {}, [ _('Mirrored from Parent Proxy') ]),
					E('table', { 'class': 'table' }, rows)
				]));
			}

			parts.push(common.footer());
			return E('div', {}, parts);
		});
	}
});
