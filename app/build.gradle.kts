import com.google.gms.googleservices.GoogleServicesPlugin.MissingGoogleServicesStrategy

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
  // alias(libs.plugins.google.devtools.ksp)
  alias(libs.plugins.secrets)
  alias(libs.plugins.google.services)
}

android {
  namespace = "com.example"
  compileSdk { version = release(36) { minorApiLevel = 1 } }

    defaultConfig {
        applicationId = "com.aistudio.sora.kxmzqr"
        minSdk = 24
    targetSdk = 36
    versionCode = 4
    versionName = "1.0.3"

    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
  }

  // Do not remove or modify these signingConfigs. They are necessary for building, installing,
  // and updating Android apps in AI Studio.
  signingConfigs {
    create("release") {
      val keystorePath = System.getenv("KEYSTORE_PATH") ?: "${rootDir}/my-upload-key.jks"
      storeFile = file(keystorePath)
      storePassword = System.getenv("STORE_PASSWORD")
      keyAlias = "upload"
      keyPassword = System.getenv("KEY_PASSWORD")
    }
    create("debugConfig") {
      storeFile = file("${rootDir}/debug.keystore")
      storePassword = "android"
      keyAlias = "androiddebugkey"
      keyPassword = "android"
    }
  }

  buildTypes {
    release {
      isCrunchPngs = false
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("release")
    }
    debug {
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("debugConfig")
    }
  }
  compileOptions {
    isCoreLibraryDesugaringEnabled = true
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
  }
  buildFeatures {
    compose = true
    buildConfig = true
  }
  testOptions {
    unitTests {
      isIncludeAndroidResources = true
      all { testTask ->
        val cachedSdkDir = file("/home/appuser/.m2/repository/org/robolectric/android-all-instrumented/16-robolectric-13921718-i7")
        if (cachedSdkDir.exists()) {
          testTask.systemProperty("robolectric.offline", "true")
          testTask.systemProperty("robolectric.dependency.dir", cachedSdkDir.absolutePath)
        }
      }
    }
  }
  dependenciesInfo {
    includeInApk = false
    includeInBundle = true
  }
}

// Configure the Secrets Gradle Plugin to use .env and .env.example files
// to match the convention used in Web projects.
secrets {
  propertiesFileName = ".env"
  defaultPropertiesFileName = ".env.example"
  ignoreList.add("FIREBASE_APPCHECK_DEBUG_TOKEN")
}

val googleServicesJson = layout.projectDirectory.file("google-services.json").asFile
val isReleaseTaskRequested =
  gradle.startParameter.taskNames.any { it.contains("Release", ignoreCase = true) }

// Fail fast for Release builds: missing Firebase config would otherwise produce a broken
// APK/AAB without generated default_web_client_id (Google Sign-In). Never commit the JSON.
if (isReleaseTaskRequested && !googleServicesJson.exists()) {
  throw GradleException(
    "Missing app/google-services.json for a Release build. " +
      "Provide the Firebase Android config via the secure CI secret (SORA_ANDROID_GOOGLE_SERVICES_JSON) " +
      "or place it locally at app/google-services.json (gitignored). " +
      "Refusing to build Release without generated Google Sign-In resources."
  )
}

googleServices {
  missingGoogleServicesStrategy =
    if (isReleaseTaskRequested) {
      MissingGoogleServicesStrategy.ERROR
    } else {
      // Debug/local dev may run without Firebase config, but Release must never pass silently.
      MissingGoogleServicesStrategy.WARN
    }
}

// When Firebase config is intentionally absent for local debug-only work, disable Google Services
// tasks so debug can still compile; Release is already fail-closed above.
if (!googleServicesJson.exists() && !isReleaseTaskRequested) {
  tasks.matching { it.name.contains("GoogleServices") }.configureEach {
    enabled = false
  }
  logger.lifecycle("app/google-services.json not found; disabling Google Services tasks for non-Release tasks.")
}

val expectedApplicationId = android.defaultConfig.applicationId ?: "com.aistudio.sora.kxmzqr"
val googleServicesJsonPath = googleServicesJson.absolutePath
val releaseValuesXmlPath =
  layout.buildDirectory
    .file("generated/res/processReleaseGoogleServices/values/values.xml")
    .get()
    .asFile
    .absolutePath

val verifyReleaseGoogleServicesResources =
  tasks.register("verifyReleaseGoogleServicesResources") {
    group = "verification"
    description =
      "Verifies Firebase Google Services config and generated default_web_client_id for Release builds."
    val applicationIdValue = expectedApplicationId
    val googleServicesPathValue = googleServicesJsonPath
    val releaseValuesPathValue = releaseValuesXmlPath
    inputs.property("applicationId", applicationIdValue)
    inputs.property("googleServicesJsonPath", googleServicesPathValue)
    inputs.property("releaseValuesXmlPath", releaseValuesPathValue)
    // Intentionally no file input for generated values XML: this task validates it exists/non-empty.
    doLast {
      val googleServicesFile = File(googleServicesPathValue)
      if (!googleServicesFile.exists()) {
        throw GradleException("Missing app/google-services.json; cannot verify Release Google Sign-In config.")
      }

      val json = groovy.json.JsonSlurper().parseText(googleServicesFile.readText()) as Map<*, *>
      val clients = json["client"] as? List<*> ?: emptyList<Any?>()
      val matchingClient =
        clients
          .mapNotNull { it as? Map<*, *> }
          .firstOrNull {
            ((it["client_info"] as? Map<*, *>)?.get("android_client_info") as? Map<*, *>)
              ?.get("package_name") == applicationIdValue
          }
          ?: throw GradleException(
            "google-services.json does not contain a client for package $applicationIdValue."
          )

      val oauthClients = matchingClient["oauth_client"] as? List<*> ?: emptyList<Any?>()
      val hasWebOAuthClient = oauthClients.mapNotNull { it as? Map<*, *> }.any { it["client_type"] == 3 }
      if (!hasWebOAuthClient) {
        throw GradleException(
          "google-services.json is missing a Web OAuth client (client_type 3) required for Firebase Google Sign-In."
        )
      }

      val valuesXml = File(releaseValuesPathValue)
      if (!valuesXml.exists()) {
        throw GradleException("Missing generated Google Services resource file: ${valuesXml.path}")
      }
      val valuesContent = valuesXml.readText()
      val webClientId =
        Regex("<string name=\\\"default_web_client_id\\\"[^>]*>([^<]+)</string>")
          .find(valuesContent)
          ?.groupValues
          ?.getOrNull(1)
          ?.trim()
      if (webClientId.isNullOrEmpty()) {
        throw GradleException("Generated Release resources are missing non-empty default_web_client_id.")
      }
      if (webClientId.contains("REPLACE", ignoreCase = true)) {
        throw GradleException("Generated default_web_client_id appears to be a placeholder.")
      }

      logger.lifecycle(
        "Verified Release Google Services config for $applicationIdValue " +
          "(configured client and default_web_client_id present)."
      )
    }
  }

tasks.matching { it.name == "processReleaseGoogleServices" }.configureEach {
  finalizedBy(verifyReleaseGoogleServicesResources)
}
tasks.matching { it.name == "mergeReleaseResources" }.configureEach {
  mustRunAfter("processReleaseGoogleServices")
}
verifyReleaseGoogleServicesResources.configure {
  mustRunAfter("processReleaseGoogleServices")
}

dependencies {
  coreLibraryDesugaring(libs.desugar.jdk.libs)
  // Transitive gRPC (via firebase-firestore) requests guava 33.6.0-android, which is
  // affected by GHSA-xxph-c9ww-hj94. Pin the patched Android flavor on the graph.
  implementation(libs.guava)
  implementation(platform(libs.androidx.compose.bom))
  implementation(platform(libs.firebase.bom))
  // implementation(libs.accompanist.permissions)
  implementation(libs.androidx.activity.compose)
  // implementation(libs.androidx.camera.camera2)
  // implementation(libs.androidx.camera.core)
  // implementation(libs.androidx.camera.lifecycle)
  // implementation(libs.androidx.camera.view)
  implementation(libs.androidx.compose.material.icons.core)
  implementation(libs.androidx.compose.material.icons.extended)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.graphics)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.datastore.preferences)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  implementation(libs.androidx.navigation.compose)
  // implementation(libs.androidx.room.ktx)
  // implementation(libs.androidx.room.runtime)
  implementation(libs.coil.compose)
  // implementation(libs.converter.moshi)
  implementation(libs.firebase.ai)
  implementation(libs.firebase.firestore)
  implementation(libs.firebase.auth)
  implementation(libs.androidx.credentials)
  implementation(libs.androidx.credentials.play.services)
  implementation(libs.googleid)
  implementation(libs.firebase.appcheck.recaptcha)
  implementation(libs.firebase.appcheck.debug)
  implementation(libs.kotlinx.coroutines.android)
  implementation(libs.kotlinx.coroutines.core)
  // implementation(libs.logging.interceptor)
  // implementation(libs.moshi.kotlin)
  // implementation(libs.okhttp)
  // implementation(libs.play.services.location)
  // implementation(libs.retrofit)
  testImplementation(libs.androidx.compose.ui.test.junit4)
  testImplementation(libs.androidx.core)
  testImplementation(libs.androidx.junit)
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  testImplementation(libs.robolectric)
  // Robolectric 4.16.1 pulls affected bcprov-jdk18on 1.81 into the test runtime only;
  // pin the patched release used by unit tests (not packaged in the APK/AAB).
  testImplementation(libs.bouncycastle.prov)
  androidTestImplementation(platform(libs.androidx.compose.bom))
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  androidTestImplementation(libs.androidx.espresso.core)
  androidTestImplementation(libs.androidx.junit)
  androidTestImplementation(libs.androidx.runner)
  debugImplementation(libs.androidx.compose.ui.test.manifest)
  debugImplementation(libs.androidx.compose.ui.tooling)
  // "ksp"(libs.androidx.room.compiler)
  // "ksp"(libs.moshi.kotlin.codegen)
}

