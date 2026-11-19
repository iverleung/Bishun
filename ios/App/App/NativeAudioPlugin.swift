import Foundation
import AVFoundation
import CryptoKit
import Capacitor

@objc(NativeAudioPlugin)
public class NativeAudioPlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate {
    public let identifier = "NativeAudioPlugin"
    public let jsName = "NativeAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise)
    ]

    private var player: AVAudioPlayer?
    private var activeCall: CAPPluginCall?
    private func stopActive() {
        player?.stop()
        player = nil
        activeCall?.resolve()
        activeCall = nil
    }

    @objc func play(_ call: CAPPluginCall) {
        stopActive()
        guard let id = call.getString("id"), ["mu", "heng"].contains(id),
              let url = Bundle.main.url(forResource: id, withExtension: "bin", subdirectory: "SecureAudio") else {
            call.reject("Audio resource is unavailable in the native pilot")
            return
        }
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
            try AVAudioSession.sharedInstance().setActive(true)
            let encrypted = try Data(contentsOf: url)
            guard encrypted.count > 28 else { throw NativeAudioError.invalidResource }
            let nonce = try AES.GCM.Nonce(data: encrypted.prefix(12))
            let box = try AES.GCM.SealedBox(nonce: nonce, ciphertext: encrypted.dropFirst(28), tag: encrypted.subdata(in: 12..<28))
            let plaintext = try AES.GCM.open(box, using: SymmetricKey(data: NativeAudioKey.value))
            let nextPlayer = try AVAudioPlayer(data: plaintext)
            nextPlayer.delegate = self
            nextPlayer.prepareToPlay()
            activeCall = call
            player = nextPlayer
            if !nextPlayer.play() {
                player = nil
                activeCall = nil
                call.reject("Native audio playback failed")
            }
        } catch {
            activeCall = nil
            player = nil
            call.reject("Native audio decryption or playback failed")
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        stopActive()
        call.resolve()
    }

    public func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        guard player === self.player else { return }
        activeCall?.resolve()
        activeCall = nil
        self.player = nil
    }

    public func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        guard player === self.player else { return }
        activeCall?.reject("Native audio decoding failed")
        activeCall = nil
        self.player = nil
    }
}

private enum NativeAudioError: Error {
    case invalidResource
}
