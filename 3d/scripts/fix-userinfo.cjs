// Workaround for containers where os.userInfo() throws uv_os_get_passwd (no passwd entry).
const os = require('node:os');
const orig = os.userInfo;
os.userInfo = function (...args) {
  try { return orig.apply(os, args); } catch (e) {
    return { uid: process.getuid ? process.getuid() : 1000, gid: process.getgid ? process.getgid() : 1000, username: process.env.USER || 'user', homedir: process.env.HOME || '/root', shell: '/bin/sh' };
  }
};
