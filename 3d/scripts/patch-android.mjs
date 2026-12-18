#!/usr/bin/env node
// Patch the Capacitor Android project for Eclipse Raid 3D:
//  - sensorLandscape + hardware acceleration + GLES 2.0 feature
//  - fullscreen immersive, keep screen on, cutout shortEdges
//  - versionCode/versionName (0.2.1-3d)
//  - custom app icons & splash images from android-res/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ANDROID = path.join(ROOT, 'android');
const RES = path.join(ANDROID, 'app/src/main/res');
const SRC = path.join(ANDROID, 'app/src/main/java');

function log(...a) { console.log('[patch-android]', ...a); }
function read(p) { return fs.readFileSync(p, 'utf8'); }
function write(p, s) { fs.writeFileSync(p, s); }

if (!fs.existsSync(ANDROID)) {
  console.error('[patch-android] android/ not found. Run `npx cap add android` first.');
  process.exit(1);
}

// 1) AndroidManifest.xml ------------------------------------------------------
{
  const p = path.join(ANDROID, 'app/src/main/AndroidManifest.xml');
  let s = read(p);
  if (!s.includes('android:hardwareAccelerated')) {
    s = s.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  }
  if (!s.includes('screenOrientation')) {
    s = s.replace(/(android:name="\.MainActivity"[\s\S]*?android:exported="true")/, '$1\n            android:screenOrientation="sensorLandscape"');
  }
  if (!s.includes('glEsVersion')) {
    s = s.replace('</manifest>', '    <uses-feature android:glEsVersion="0x00020000" android:required="true" />\n</manifest>');
  }
  write(p, s);
  log('patched AndroidManifest.xml (sensorLandscape, hardwareAccelerated, GLES2)');
}

// 2) app/build.gradle version ------------------------------------------------
{
  const p = path.join(ANDROID, 'app/build.gradle');
  let s = read(p);
  s = s.replace(/versionCode\s+\d+/, 'versionCode 3');
  s = s.replace(/versionName\s+"[^"]*"/, 'versionName "0.2.1-3d"');
  write(p, s);
  log('versionCode=3 versionName=0.2.1-3d');
}

// 3) styles.xml: fullscreen immersive ---------------------------------------
{
  const p = path.join(RES, 'values/styles.xml');
  let s = read(p);
  const extra = `
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowContentOverlay">@null</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
        <item name="android:statusBarColor">#0b1024</item>
        <item name="android:navigationBarColor">#0b1024</item>`;
  if (!s.includes('windowFullscreen')) {
    s = s.replace(/(<style name="AppTheme\.NoActionBar"[\s\S]*?)(<\/style>)/, `$1${extra}\n    $2`);
    s = s.replace(/(<style name="AppTheme\.NoActionBarLaunch"[\s\S]*?)(<\/style>)/, `$1${extra}\n    $2`);
  }
  write(p, s);
  log('patched styles.xml (fullscreen, shortEdges, dark bars)');
}

// 4) strings.xml -----------------------------------------------------------
{
  const p = path.join(RES, 'values/strings.xml');
  let s = read(p);
  s = s.replace(/<string name="app_name">[^<]*<\/string>/, '<string name="app_name">Eclipse Raid 3D</string>');
  s = s.replace(/<string name="title_activity_main">[^<]*<\/string>/, '<string name="title_activity_main">Eclipse Raid 3D</string>');
  write(p, s);
  log('patched strings.xml');
}

// 5) ic_launcher_background color ------------------------------------------
{
  const p = path.join(RES, 'values/ic_launcher_background.xml');
  if (fs.existsSync(p)) {
    write(p, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0b1024</color>\n</resources>\n`);
  }
}

// 6) icons & splash ---------------------------------------------------------
{
  const iconRoot = path.join(ROOT, 'android-res/icons');
  let n = 0;
  if (fs.existsSync(iconRoot)) {
    for (const dens of fs.readdirSync(iconRoot)) {
      const dst = path.join(RES, `mipmap-${dens}`);
      if (!fs.existsSync(dst)) fs.mkdirSync(dst, { recursive: true });
      for (const f of fs.readdirSync(path.join(iconRoot, dens))) {
        fs.copyFileSync(path.join(iconRoot, dens, f), path.join(dst, f));
        n++;
      }
    }
  }
  const splashRoot = path.join(ROOT, 'android-res/splash');
  let sn = 0;
  if (fs.existsSync(splashRoot)) {
    for (const f of fs.readdirSync(splashRoot)) {
      const dstDir = path.join(RES, f.replace('.png', ''));
      if (!fs.existsSync(dstDir)) fs.mkdirSync(dstDir, { recursive: true });
      fs.copyFileSync(path.join(splashRoot, f), path.join(dstDir, 'splash.png'));
      sn++;
    }
  }
  log(`copied ${n} icon files, ${sn} splash images`);
}

// 7) MainActivity: immersive sticky + keep screen on -----------------------
{
  const dirs = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(d, e.name)); else if (e.name === 'MainActivity.java') dirs.push(path.join(d, e.name)); } };
  walk(SRC);
  for (const p of dirs) {
    const s = read(p);
    const pkg = (s.match(/package\s+([\w.]+);/) || [])[1] || 'com.eclipse.raid3d';
    const java = `package ${pkg};

import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUi();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
}
`;
    write(p, java);
    log('patched MainActivity.java (immersive fullscreen, keep screen on)', path.relative(ROOT, p));
  }
}

log('done ✔');
