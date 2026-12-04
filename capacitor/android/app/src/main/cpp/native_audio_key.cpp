#include <jni.h>

#include <array>
#include <cstdint>

namespace bishun::audio {
extern const std::array<std::uint8_t, 32> maskedKey;
extern const std::array<std::uint8_t, 32> keyMask;
}  // namespace bishun::audio

namespace {

jbyteArray nativeAudioKey(JNIEnv* environment, jclass) {
    std::array<std::uint8_t, 32> key{};
    for (std::size_t index = 0; index < key.size(); ++index) {
        key[index] = bishun::audio::maskedKey[index] ^ bishun::audio::keyMask[index];
    }

    jbyteArray result = environment->NewByteArray(static_cast<jsize>(key.size()));
    if (result != nullptr) {
        environment->SetByteArrayRegion(result, 0, static_cast<jsize>(key.size()), reinterpret_cast<const jbyte*>(key.data()));
    }
    volatile std::uint8_t* bytes = key.data();
    for (std::size_t index = 0; index < key.size(); ++index) bytes[index] = 0;
    if (result == nullptr) return nullptr;
    if (environment->ExceptionCheck()) {
        environment->DeleteLocalRef(result);
        return nullptr;
    }
    return result;
}

const JNINativeMethod methods[] = {
    {"nativeAudioKey", "()[B", reinterpret_cast<void*>(nativeAudioKey)},
};

}  // namespace

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* virtualMachine, void*) {
    JNIEnv* environment = nullptr;
    if (virtualMachine->GetEnv(reinterpret_cast<void**>(&environment), JNI_VERSION_1_6) != JNI_OK) return JNI_ERR;
    jclass plugin = environment->FindClass("net/icomes/bishun/NativeAudioPlugin");
    if (plugin == nullptr) return JNI_ERR;
    const jint registered = environment->RegisterNatives(plugin, methods, 1);
    environment->DeleteLocalRef(plugin);
    return registered == JNI_OK ? JNI_VERSION_1_6 : JNI_ERR;
}
