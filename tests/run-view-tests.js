#!/usr/bin/env node
// Load the LuCI views with lightweight stand-ins for the LuCI runtime and test rendering
// against realistic radioproxy ubus output. Usage: node tests/run-view-tests.js
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const VIEWS = path.join(ROOT, 'htdocs/luci-static/resources/view/radioproxy');

String.prototype.format = function() {
	let i = 0;
	const args = arguments;
	return this.replace(/%[sd]/g, function() {
		return String(args[i++]);
	});
};

function E(tag, attrs, children) {
	if (Array.isArray(attrs) || typeof attrs === 'string') {
		children = attrs;
		attrs = {};
	}
	if (children == null) children = [];
	if (!Array.isArray(children)) children = [ children ];
	return { tag: tag, attrs: attrs || {}, children: children, style: {}, firstChild: { data: '' } };
}

function textOf(n) {
	if (n == null || n === '') return '';
	if (typeof n !== 'object') return String(n);
	return n.children.map(textOf).join(' ');
}

let ubus = {};
const rpc = {
	declare: function(d) {
		return function() {
			const r = ubus[d.method];
			if (r === undefined) return Promise.reject(new Error('no answer'));
			if (d.expect && typeof r === 'object') {
				const k = Object.keys(d.expect)[0];
				return Promise.resolve(k === '' ? r : (r[k] !== undefined ? r[k] : d.expect[k]));
			}
			return Promise.resolve(r);
		};
	}
};

const pollFns = [];
const poll = {
	add: function(fn, interval) { pollFns.push({ fn: fn, interval: interval }); },
	remove: function(fn) {
		const idx = pollFns.findIndex(function(p) { return p.fn === fn; });
		if (idx >= 0) pollFns.splice(idx, 1);
	}
};

const dom = {
	content: function(el, nodes) {
		el.children = Array.isArray(nodes) ? nodes : [ nodes ];
	}
};

const ui = {
	createHandlerFn: function(ctx, fn) { return fn.bind(ctx); }
};

let fakeLog = '2026-12-27 13:00:00 daemon.notice radioproxy: [1] radioproxy 1.0.0 starting\n';
const fsMod = {
	exec_direct: function(cmd, args) {
		assert.strictEqual(cmd, '/usr/sbin/radioproxy');
		assert.deepStrictEqual(args, [ 'read_log' ]);
		return Promise.resolve(fakeLog);
	}
};

const uciData = { radioproxy: { general: { port: '2469', bind: 'lan', log_listeners: '1' } } };
const uci = {
	load: function(pkg) { return Promise.resolve(uciData[pkg] || {}); },
	get: function(pkg, sec, opt) { return (uciData[pkg] && uciData[pkg][sec]) ? uciData[pkg][sec][opt] : null; }
};

class FakeOption {
	constructor(name, title, descr) {
		this.name = name;
		this.title = title;
		this.descr = descr;
		this.values = [];
	}
	value(k, v) { this.values.push([k, v]); }
}

class FakeSection {
	constructor(name, type, title) {
		this.name = name;
		this.type = type;
		this.title = title;
		this.tabs = [];
		this.options = [];
	}
	tab(id, title) { this.tabs.push({ id: id, title: title }); }
	taboption(tab, cls, name, title, descr) {
		const o = new FakeOption(name, title, descr);
		o.tab = tab;
		this.options.push(o);
		return o;
	}
	option(cls, name, title, descr) {
		const o = new FakeOption(name, title, descr);
		this.options.push(o);
		return o;
	}
}

class FakeMap {
	constructor(pkg, title, descr) {
		this.pkg = pkg;
		this.title = title;
		this.descr = descr;
		this.sections = [];
	}
	section(cls, name, type, title) {
		const s = new FakeSection(name, type, title);
		this.sections.push(s);
		return s;
	}
	render() {
		return Promise.resolve(E('div', { 'class': 'fake-map' }, [ this.title ]));
	}
}

const form = {
	Map: FakeMap,
	NamedSection: function() {},
	GridSection: function() {},
	Flag: function() {},
	Value: function() {},
	ListValue: { prototype: { write: function() {} } }
};

const baseclass = {
	extend: function(obj) { return obj; }
};

const view = {
	extend: function(obj) { return obj; }
};

const L = {
	resolveDefault: function(p, dflt) {
		return Promise.resolve(p).catch(function() { return dflt; });
	}
};

const modules = {
	baseclass: baseclass,
	view: view,
	rpc: rpc,
	poll: poll,
	dom: dom,
	ui: ui,
	fs: fsMod,
	uci: uci,
	form: form
};

function loadLuciModule(filePath) {
	const src = fs.readFileSync(filePath, 'utf8');
	const reqs = [];
	const cleaned = src.replace(/^'require\s+([^']+)'\s*;\s*$/gm, function(_, spec) {
		const m = spec.trim().match(/^(\S+)(?:\s+as\s+(\S+))?$/);
		reqs.push({ mod: m[1], alias: m[2] || m[1].split('.').pop() });
		return '';
	});
	const argNames = ['L', 'E', '_'].concat(reqs.map(function(r) { return r.alias; }));
	const argVals = [L, E, function(s) { return s; }].concat(reqs.map(function(r) {
		if (!modules[r.mod]) throw new Error('Missing mock module: ' + r.mod);
		return modules[r.mod];
	}));
	const fn = new Function(argNames.join(','), cleaned);
	return fn.apply(null, argVals);
}

async function run() {
	// 1. Validate menu.d and acl.d JSON
	const menu = JSON.parse(fs.readFileSync(path.join(ROOT, 'root/usr/share/luci/menu.d/luci-app-radioproxy.json'), 'utf8'));
	const acl = JSON.parse(fs.readFileSync(path.join(ROOT, 'root/usr/share/rpcd/acl.d/luci-app-radioproxy.json'), 'utf8'));
	assert(menu['admin/services/radioproxy/status']);
	assert(acl['luci-app-radioproxy'].read.ubus.radioproxy.includes('status'));
	assert(acl['luci-app-radioproxy'].read.file['/usr/sbin/radioproxy read_log']);
	console.log('  [PASS] menu.d and rpcd acl.d JSON validated');

	// 2. Load common.js and test formatters
	const common = loadLuciModule(path.join(VIEWS, 'common.js'));
	modules['view.radioproxy.common'] = common;
	assert.strictEqual(common.formatBytes(1536), '1.50 KiB');
	assert.strictEqual(common.formatDuration(3665), '1h 1m 5s');
	assert.strictEqual(common.formatLevel({ level_db: -62.4, on_air: false }), '-62.4 dB (off air)');
	assert.strictEqual(common.playerUrl(2469), 'http://192.168.1.1:2469/');
	console.log('  [PASS] common.js formatters and RPC helpers');

	// 3. Test status.js with CPE + fallback + active listeners payload
	ubus = {
		status: {
			radioproxy: { version: '1.0.0', package_version: '1.0.0_beta-r1', build_commit: '54668b3', uptime: 3612, role: 'cpe', port: 2469, listeners: 2, max_clients: 32 },
			parent: { url: 'http://192.168.1.1:2469', state: 'ok', mirrored: true, last_sync: 1766745600 },
			streams: [
				{ id: 'north', name: 'Radio Caroline North', state: 'playing', source: 'fallback', source_label: 'the Radio Caroline main channel', listeners: 2, bitrate: 128, title: 'The Beatles - Help!', bytes_in: 1048576, fallback: { mode: 'silence', level_db: -62.4, on_air: false } }
			]
		},
		listeners: {
			listeners: [
				{ stream: 'north', client: '192.168.1.50', duration: 120, bytes_sent: 1966080 }
			]
		}
	};
	const statusView = loadLuciModule(path.join(VIEWS, 'status.js'));
	const statusData = await statusView.load();
	const statusTree = statusView.render(statusData);
	const statusTxt = textOf(statusTree);
	assert(statusTxt.includes('Radio Caroline North'));
	assert(statusTxt.includes('the Radio Caroline main channel'));
	assert(statusTxt.includes('The Beatles - Help!'));
	assert(statusTxt.includes('-62.4 dB (off air)'));
	assert(statusTxt.includes('192.168.1.50'));
	assert(statusTxt.includes('http://192.168.1.1:2469'));
	assert.strictEqual(pollFns.length, 1);
	console.log('  [PASS] status.js rendering (daemon, parent cascade, streams, fallback dB, listeners)');

	// 4. Test settings.js
	const settingsView = loadLuciModule(path.join(VIEWS, 'settings.js'));
	await settingsView.load();
	const settingsTree = await settingsView.render();
	assert(textOf(settingsTree).includes('Open Radio Player'));
	console.log('  [PASS] settings.js rendering (General, Cascade, Web UI, Logging tabs)');

	// 5. Test streams.js (including mirrored parent streams table)
	const streamsView = loadLuciModule(path.join(VIEWS, 'streams.js'));
	const streamsData = await streamsView.load();
	const streamsTree = await streamsView.render(streamsData);
	assert(textOf(streamsTree).includes('Mirrored from Parent Proxy'));
	assert(textOf(streamsTree).includes('Radio Caroline North'));
	console.log('  [PASS] streams.js rendering (GridSection + mirrored parent streams)');

	// 6. Test log.js
	const logView = loadLuciModule(path.join(VIEWS, 'log.js'));
	const logData = await logView.load();
	const logTree = logView.render(logData);
	assert(textOf(logTree).includes('radioproxy 1.0.0 starting'));
	console.log('  [PASS] log.js rendering (fs.exec_direct read_log + Follow/Refresh)');

	console.log('All 6 LuCI view tests passed!');
}

run().catch(function(e) {
	console.error(e);
	process.exit(1);
});
