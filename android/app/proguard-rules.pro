# Capacitor supplies consumer rules for annotated plugins and reflective calls.
# Keep application bridge method names and the native declaration used by RegisterNatives.
-keepclassmembers class net.icomes.bishun.NativeAudioPlugin {
    @com.getcapacitor.PluginMethod <methods>;
}
-keepclassmembers,allowoptimization class net.icomes.bishun.NativeAudioPlugin {
    private static native byte[] nativeAudioKey();
}
