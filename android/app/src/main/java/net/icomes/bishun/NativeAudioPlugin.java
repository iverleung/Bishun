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
    private MediaPlayer player;
    private PluginCall activeCall;
    private String activeId;

    private void emit(String phase, String id) {
        if (id == null || id.isEmpty()) return;
        JSObject data = new JSObject();
        data.put("id", id);
        data.put("phase", phase);
        notifyListeners("state", data);
    }

    private void stopActive() {
        if (player != null) {
            try {
                player.stop();
            } catch (IllegalStateException ignored) {
                // Playback had not started yet; releasing below is still required.
            }
            player.release();
            player = null;
            emit("cancelled", activeId);
            activeId = null;
        }
        if (activeCall != null) {
            activeCall.resolve();
            activeCall = null;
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
        if (!"mu".equals(id) && !"heng".equals(id)) {
            emit("failed", id);
            call.reject("Audio resource is unavailable in the native pilot");
            return;
        }
        MediaPlayer nextPlayer = null;
        try {
            byte[] encrypted = readAsset(id);
            if (encrypted.length <= 28) throw new IOException("Invalid encrypted resource");
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(NativeAudioKey.value(), "AES"), new GCMParameterSpec(128, Arrays.copyOfRange(encrypted, 0, 12)));
            byte[] ciphertextAndTag = new byte[encrypted.length - 12];
            System.arraycopy(encrypted, 28, ciphertextAndTag, 0, encrypted.length - 28);
            System.arraycopy(encrypted, 12, ciphertextAndTag, encrypted.length - 28, 16);
            byte[] plaintext = cipher.doFinal(ciphertextAndTag);

            nextPlayer = new MediaPlayer();
            nextPlayer.setDataSource(new MemoryDataSource(plaintext));
            nextPlayer.setOnCompletionListener(current -> {
                if (player != current) {
                    current.release();
                    return;
                }
                emit("ended", activeId);
                if (activeCall != null) activeCall.resolve();
                activeCall = null;
                activeId = null;
                current.release();
                player = null;
            });
            nextPlayer.setOnErrorListener((current, what, extra) -> {
                if (player != current) {
                    current.release();
                    return true;
                }
                emit("failed", activeId);
                if (activeCall != null) activeCall.reject("Native audio decoding failed");
                activeCall = null;
                activeId = null;
                current.release();
                player = null;
                return true;
            });
            nextPlayer.prepare();
            activeCall = call;
            player = nextPlayer;
            activeId = id;
            nextPlayer.start();
            emit("started", id);
        } catch (Exception error) {
            if (nextPlayer != null) nextPlayer.release();
            if (player == nextPlayer) player = null;
            activeCall = null;
            activeId = null;
            emit("failed", id);
            call.reject("Native audio decryption or playback failed");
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
        public void close() {}
    }
}
