#!/usr/bin/env python3
"""Download Credential Manager AAR/JAR deps via curl (proxy-friendly) into tools/deps."""
import os, subprocess, sys
DEPS = [
 ("androidx.activity","activity","1.5.1"),("androidx.annotation","annotation","1.5.0"),
 ("androidx.annotation","annotation-experimental","1.0.0"),("androidx.arch.core","core-common","2.1.0"),
 ("androidx.arch.core","core-runtime","2.1.0"),("androidx.collection","collection","1.1.0"),
 ("androidx.core","core","1.0.0"),("androidx.core","core-ktx","1.2.0"),
 ("androidx.credentials","credentials","1.3.0"),
 ("androidx.credentials","credentials-play-services-auth","1.3.0"),
 ("androidx.customview","customview","1.0.0"),("androidx.fragment","fragment","1.5.7"),
 ("androidx.lifecycle","lifecycle-common","2.5.1"),("androidx.lifecycle","lifecycle-common-java8","2.5.1"),
 ("androidx.lifecycle","lifecycle-livedata-core","2.5.1"),("androidx.lifecycle","lifecycle-runtime","2.5.1"),
 ("androidx.lifecycle","lifecycle-viewmodel","2.5.1"),("androidx.lifecycle","lifecycle-viewmodel-savedstate","2.5.1"),
 ("androidx.loader","loader","1.1.0"),("androidx.savedstate","savedstate","1.2.0"),
 ("androidx.tracing","tracing","1.0.0"),("androidx.versionedparcelable","versionedparcelable","1.0.0"),
 ("androidx.viewpager","viewpager","1.0.0"),
 ("com.google.android.gms","play-services-auth","21.1.1"),
 ("com.google.android.gms","play-services-auth-api-phone","18.0.2"),
 ("com.google.android.gms","play-services-auth-base","18.0.10"),
 ("com.google.android.gms","play-services-base","18.3.0"),
 ("com.google.android.gms","play-services-basement","18.3.0"),
 ("com.google.android.gms","play-services-fido","21.0.0"),
 ("com.google.android.gms","play-services-tasks","18.1.0"),
 ("com.google.android.libraries.identity.googleid","googleid","1.1.1"),
]
JARS = [  # maven central
 ("org.jetbrains.kotlin","kotlin-stdlib","1.8.22"),
 ("org.jetbrains.kotlinx","kotlinx-coroutines-core-jvm","1.7.3"),
 ("org.jetbrains.kotlinx","kotlinx-coroutines-android","1.7.3"),
]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "tools", "deps")
os.makedirs(out, exist_ok=True)
for g,a,v in DEPS:
    fn = f"{a}-{v}.aar"; dest = os.path.join(out, fn)
    if not os.path.exists(dest):
        url = f"https://maven.google.com/{g.replace('.','/')}/{a}/{v}/{fn}"
        print("fetch", fn)
        r = subprocess.run(["curl","-fsSL","-o",dest,url])
        if r.returncode != 0:  # some artifacts ship as plain JAR
            os.path.exists(dest) and os.remove(dest); fn = f"{a}-{v}.jar"; dest = os.path.join(out, fn)
            if not os.path.exists(dest):
                subprocess.run(["curl","-fsSL","-o",dest,url[:-4]+".jar"], check=True)
for g,a,v in JARS:
    fn = f"{a}-{v}.jar"; dest = os.path.join(out, fn)
    if not os.path.exists(dest):
        url = f"https://repo1.maven.org/maven2/{g.replace('.','/')}/{a}/{v}/{fn}"
        print("fetch", fn)
        r = subprocess.run(["curl","-fsSL","-o",dest,url])
        if r.returncode != 0:  # some artifacts ship as plain JAR
            os.path.exists(dest) and os.remove(dest); fn = f"{a}-{v}.jar"; dest = os.path.join(out, fn)
            if not os.path.exists(dest):
                subprocess.run(["curl","-fsSL","-o",dest,url[:-4]+".jar"], check=True)
print("deps ready:", len(os.listdir(out)))
