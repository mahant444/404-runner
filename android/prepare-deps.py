#!/usr/bin/env python3
"""Extract AAR deps, merge their manifest components into the app manifest."""
import os, zipfile, xml.etree.ElementTree as ET, shutil, sys
ROOT = os.path.dirname(os.path.abspath(__file__))
DEPS = os.path.join(ROOT, "tools", "deps")
BUILD = os.path.join(ROOT, "app", "build")
EXTRACT = os.path.join(BUILD, "deps")
A = "{http://schemas.android.com/apk/res/android}"
ET.register_namespace("android", "http://schemas.android.com/apk/res/android")
shutil.rmtree(EXTRACT, ignore_errors=True); os.makedirs(EXTRACT)
jars, resdirs, packages = [], [], []
app_manifest = ET.parse(os.path.join(ROOT, "app", "AndroidManifest.xml"))
app_root = app_manifest.getroot()
app_el = app_root.find("application")
seen_perm = {e.get(A+"name") for e in app_root.findall("uses-permission")}
seen_comp = {(e.tag, e.get(A+"name")) for e in app_el}
for fn in sorted(os.listdir(DEPS)):
    path = os.path.join(DEPS, fn)
    if fn.endswith(".jar"):
        jars.append(path); continue
    dest = os.path.join(EXTRACT, fn[:-4]); os.makedirs(dest)
    with zipfile.ZipFile(path) as z: z.extractall(dest)
    if os.path.exists(os.path.join(dest, "classes.jar")): jars.append(os.path.join(dest, "classes.jar"))
    libs = os.path.join(dest, "libs")
    if os.path.isdir(libs):
        jars += [os.path.join(libs, f) for f in os.listdir(libs) if f.endswith(".jar")]
    if os.path.isdir(os.path.join(dest, "res")) and os.listdir(os.path.join(dest, "res")):
        resdirs.append(os.path.join(dest, "res"))
    mf = os.path.join(dest, "AndroidManifest.xml")
    if os.path.exists(mf):
        try: root = ET.parse(mf).getroot()
        except ET.ParseError: continue
        pkg = root.get("package")
        if pkg: packages.append(pkg)
        for e in root.findall("uses-permission"):
            if e.get(A+"name") not in seen_perm:
                seen_perm.add(e.get(A+"name")); app_root.insert(0, e)
        lib_app = root.find("application")
        if lib_app is not None:
            for e in lib_app:
                key = (e.tag, e.get(A+"name"))
                if key not in seen_comp:
                    seen_comp.add(key); app_el.append(e)
app_manifest.write(os.path.join(BUILD, "merged-manifest.xml"), encoding="utf-8", xml_declaration=True)
open(os.path.join(BUILD, "jars.txt"), "w").write("\n".join(jars))
open(os.path.join(BUILD, "resdirs.txt"), "w").write("\n".join(resdirs))
open(os.path.join(BUILD, "packages.txt"), "w").write(":".join(sorted(set(packages))))
print(f"jars={len(jars)} resdirs={len(resdirs)} packages={len(set(packages))}")
