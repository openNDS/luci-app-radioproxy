# luci-app-radioproxy

LuCI application for [radioproxy](https://github.com/openNDS/radioproxy), the on-demand radio stream proxy daemon for OpenWrt.

Status: **1.0.0beta (development).**

The source stays in this repository. The OpenWrt `luci` feed carries only `applications/luci-app-radioproxy/Makefile`, a copy of `linux_openwrt/luci-app-radioproxy/Makefile`, which downloads the tagged release tarball from GitHub and installs from it.

## Pages

Services > Radio Proxy:

* **Settings** — `config radioproxy 'general'` options in `/etc/config/radioproxy`.
* **Streams** — `config stream` station list.
* **Status** — live daemon, parent and per-station status over ubus (`ubus call radioproxy status`).
* **Log** — `radioproxy read_log`.

## License

GPL-2.0-only. See [LICENSE](LICENSE).
