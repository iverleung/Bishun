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
    private var activeId: String?
    private var backgroundObserver: NSObjectProtocol?

    override public func load() {
        super.load()
        backgroundObserver = NotificationCenter.default.addObserver(
            forName: UIApplication.willResignActiveNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.stopActive()
        }
    }

    deinit {
        if let backgroundObserver { NotificationCenter.default.removeObserver(backgroundObserver) }
    }

    private func emit(_ phase: String, id: String?) {
        guard let id, !id.isEmpty else { return }
        notifyListeners("state", data: ["id": id, "phase": phase])
    }

    private func stopActive() {
        if player != nil {
            player?.stop()
            player = nil
            emit("cancelled", id: activeId)
            activeId = nil
        }
        activeCall?.resolve()
        activeCall = nil
    }

    @objc func play(_ call: CAPPluginCall) {
        stopActive()
        guard let id = call.getString("id"),
              id.range(of: "^[a-z]+-[a-f0-9]{12}$", options: .regularExpression) != nil,
              let url = Bundle.main.url(forResource: id, withExtension: "bin", subdirectory: "SecureAudio") else {
            emit("failed", id: call.getString("id"))
            call.reject("Audio resource is unavailable")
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
            #if DEBUG
            if ProcessInfo.processInfo.arguments.contains("-BishunSlowNativeAudio") {
                nextPlayer.enableRate = true
                nextPlayer.rate = 0.2
            }
            #endif
            nextPlayer.prepareToPlay()
            activeCall = call
            player = nextPlayer
            activeId = id
            if !nextPlayer.play() {
                player = nil
                activeCall = nil
                activeId = nil
                emit("failed", id: id)
                call.reject("Native audio playback failed")
            } else {
                emit("started", id: id)
            }
        } catch {
            activeCall = nil
            player = nil
            activeId = nil
            emit("failed", id: id)
            call.reject("Native audio decryption or playback failed")
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        stopActive()
        call.resolve()
    }

    public func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        guard player === self.player else { return }
        emit("ended", id: activeId)
        activeCall?.resolve()
        activeCall = nil
        self.player = nil
        activeId = nil
    }

    public func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        guard player === self.player else { return }
        emit("failed", id: activeId)
        activeCall?.reject("Native audio decoding failed")
        activeCall = nil
        self.player = nil
        activeId = nil
    }
}

private enum NativeAudioError: Error {
    case invalidResource
}
