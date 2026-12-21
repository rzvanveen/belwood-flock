plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// On GitHub every build gets the next number, so phones can tell a newer version apart.
// Built anywhere else (Android Studio), the app is version 1.
val buildNumber = System.getenv("BH_VERSION_CODE")?.toIntOrNull() ?: 1
// The permanent signing key. Every update must be signed with it, or phones refuse it.
val keystorePath: String? = System.getenv("BH_KEYSTORE")

android {
    namespace = "ca.belwoodhills.flock"
    compileSdk = 34

    defaultConfig {
        applicationId = "ca.belwoodhills.flock"
        minSdk = 26
        targetSdk = 34
        versionCode = buildNumber
        versionName = "$buildNumber"
    }

    signingConfigs {
        if (keystorePath != null) {
            create("release") {
                storeFile = file(keystorePath)
                storeType = "PKCS12"
                storePassword = System.getenv("BH_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("BH_KEY_ALIAS")
                keyPassword = System.getenv("BH_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (keystorePath != null) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.webkit:webkit:1.11.0")
    implementation("androidx.core:core:1.13.1")
}
