plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.eclipse.raid"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.eclipse.raid"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0-proto"
    }

    signingConfigs {
        getByName("debug") {
            // Local sandboxes without a usable HOME can point this at an existing debug keystore.
            // CI simply uses the standard ~/.android/debug.keystore that AGP generates itself.
            val override = System.getenv("ANDROID_DEBUG_KEYSTORE")
            if (!override.isNullOrBlank() && file(override).exists()) {
                storeFile = file(override)
            }
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.constraintlayout:constraintlayout:2.1.4")
    testImplementation("junit:junit:4.13.2")
}
