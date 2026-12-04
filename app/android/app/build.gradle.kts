plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "net.icomes.bishun"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.forceorigin.bishun"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    buildTypes {
        release {
            // TODO: Add your own signing config for the release build.
            // Signing with the debug keys for now, so `flutter run --release` works.
            signingConfig = signingConfigs.getByName("debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}

// 字形包是构建产物、不入库（根 .gitignore 的 app/assets/pack/）。缺它时 Flutter 只打印
// "unable to find directory entry in pubspec.yaml" 却继续构建，产出的 APK 没有 pack，
// 装到设备上首启才报错。这里在 preBuild 前硬失败，把问题留在构建期。
// 只查文件存在性，不调 node，避免给构建引入额外的 PATH 依赖。
tasks.matching { it.name == "preBuild" }.configureEach {
    doFirst {
        val pack = rootProject.projectDir.parentFile.resolve("assets/pack/glyphs.pack")
        if (!pack.exists()) {
            throw GradleException(
                "缺少字形包 ${pack.path}。先在仓库根执行 npm run app:pack 生成后再构建。"
            )
        }
    }
}
