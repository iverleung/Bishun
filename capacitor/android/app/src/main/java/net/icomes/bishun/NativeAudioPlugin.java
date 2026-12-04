package net.icomes.bishun;

import android.media.MediaDataSource;
import android.media.MediaPlayer;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

@CapacitorPlugin(name = "NativeAudio")
public class NativeAudioPlugin extends Plugin {
    private static final String NATIVE_FAILURE = loadNativeLibrary();

    private MediaPlayer player;
    private MemoryDataSource dataSource;
    private PluginCall activeCall;
    private String activeId;

    private static String loadNativeLibrary() {
        try {
            System.loadLibrary("native_audio_key");
            return null;
        } catch (LinkageError | SecurityException error) {
            return error.getClass().getSimpleName();
        }
    }

    private static native byte[] nativeAudioKey();

    private static byte[] readNativeKey() throws IOException {
        if (NATIVE_FAILURE != null) throw new IOException("Native key library unavailable: " + NATIVE_FAILURE);
        try {
            byte[] key = nativeAudioKey();
            if (key == null || key.length != 32) throw new IOException("Native key is unavailable");
            return key;
        } catch (RuntimeException | LinkageError error) {
            throw new IOException("Native key reconstruction failed", error);
        }
    }

    private static void wipe(byte[] bytes) {
        if (bytes != null) Arrays.fill(bytes, (byte) 0);
    }

    private static void release(MediaPlayer current, MemoryDataSource source) {
        try {
            if (current != null) {
                try {
                    current.stop();
                } catch (IllegalStateException ignored) {
                    // Releasing is still required when preparation or playback did not finish.
                }
                current.release();
            }
        } finally {
            if (source != null) source.close();
        }
    }

    private void emit(String phase, String id) {
        if (id == null || id.isEmpty()) return;
        JSObject data = new JSObject();
        data.put("id", id);
        data.put("phase", phase);
        notifyListeners("state", data);
    }

    private void stopActive() {
        MediaPlayer previousPlayer = player;
        MemoryDataSource previousSource = dataSource;
        PluginCall previousCall = activeCall;
        String previousId = activeId;
        player = null;
        dataSource = null;
        activeCall = null;
        activeId = null;
        release(previousPlayer, previousSource);
        if (previousPlayer != null) emit("cancelled", previousId);
        if (previousCall != null) previousCall.resolve();
    }

    private void finishActive(MediaPlayer current, MemoryDataSource source, boolean failed) {
        if (player != current) {
            release(current, source);
            return;
        }
        PluginCall call = activeCall;
        String id = activeId;
        player = null;
        dataSource = null;
        activeCall = null;
        activeId = null;
        release(current, source);
        emit(failed ? "failed" : "ended", id);
        if (call != null) {
            if (failed) call.reject("Native audio decoding failed");
            else call.resolve();
        }
    }

    private byte[] readAsset(String id) throws IOException {
        try (java.io.InputStream stream = getContext().getAssets().open("secure-audio/" + id + ".bin");
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = stream.read(buffer)) != -1) output.write(buffer, 0, count);
            return output.toByteArray();
        }
    }

    @PluginMethod
    public void play(PluginCall call) {
        stopActive();
        String id = call.getString("id");
        if (id == null || !id.matches("[a-z]+-[a-f0-9]{12}")) {
            emit("failed", id);
            call.reject("Audio resource is unavailable");
            return;
        }
        MediaPlayer nextPlayer = null;
        MemoryDataSource nextSource = null;
        byte[] encrypted = null;
        byte[] nonce = null;
        byte[] key = null;
        byte[] ciphertextAndTag = null;
        byte[] plaintext = null;
        try {
            encrypted = readAsset(id);
            if (encrypted.length <= 28) throw new IOException("Invalid encrypted resource");
            nonce = Arrays.copyOfRange(encrypted, 0, 12);
            key = readNativeKey();
            SecretKeySpec keySpec = new SecretKeySpec(key, "AES");
            wipe(key);
            key = null;
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, keySpec, new GCMParameterSpec(128, nonce));
            ciphertextAndTag = new byte[encrypted.length - 12];
            System.arraycopy(encrypted, 28, ciphertextAndTag, 0, encrypted.length - 28);
            System.arraycopy(encrypted, 12, ciphertextAndTag, encrypted.length - 28, 16);
            plaintext = cipher.doFinal(ciphertextAndTag);

            nextPlayer = new MediaPlayer();
            nextSource = new MemoryDataSource(plaintext);
            plaintext = null;
            final MemoryDataSource callbackSource = nextSource;
            nextPlayer.setDataSource(nextSource);
            nextPlayer.setOnCompletionListener(current -> finishActive(current, callbackSource, false));
            nextPlayer.setOnErrorListener((current, what, extra) -> {
                finishActive(current, callbackSource, true);
                return true;
            });
            nextPlayer.prepare();
            activeCall = call;
            player = nextPlayer;
            dataSource = nextSource;
            activeId = id;
            nextPlayer.start();
            if (player != nextPlayer) return;
            emit("started", id);
            nextPlayer = null;
            nextSource = null;
        } catch (Exception error) {
            if (player == nextPlayer) {
                player = null;
                dataSource = null;
                activeCall = null;
                activeId = null;
            }
            emit("failed", id);
            call.reject("Native audio decryption or playback failed");
        } finally {
            wipe(encrypted);
            wipe(nonce);
            wipe(key);
            wipe(ciphertextAndTag);
            wipe(plaintext);
            release(nextPlayer, nextSource);
        }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        stopActive();
        call.resolve();
    }

    @Override
    protected void handleOnPause() {
        stopActive();
    }

    private static class MemoryDataSource extends MediaDataSource {
        private final byte[] bytes;

        MemoryDataSource(byte[] bytes) {
            this.bytes = bytes;
        }

        @Override
        public int readAt(long position, byte[] buffer, int offset, int size) {
            if (position >= bytes.length) return -1;
            int count = (int) Math.min(size, bytes.length - position);
            System.arraycopy(bytes, (int) position, buffer, offset, count);
            return count;
        }

        @Override
        public long getSize() {
            return bytes.length;
        }

        @Override
        public void close() {
            wipe(bytes);
        }
    }
}
