import XCTest

final class AppUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments += ["-BishunSlowNativeAudio"]
        app.launch()
        let continueButton = app.buttons["Continue"].firstMatch
        if continueButton.waitForExistence(timeout: 1) { continueButton.tap() }
    }

    private func submit(_ text: String, clearingExistingInput: Bool = false) {
        let input = app.textFields.element(boundBy: 0)
        XCTAssertTrue(input.waitForExistence(timeout: 10))
        input.tap()
        if clearingExistingInput {
            let clear = app.buttons["清空"].firstMatch
            XCTAssertTrue(clear.waitForExistence(timeout: 5))
            clear.tap()
        }
        input.typeText(text)
        let submit = app.buttons["查询"].firstMatch
        XCTAssertTrue(submit.waitForExistence(timeout: 5))
        submit.tap()
    }

    private func reopenQuery() -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH '重新查询'")).firstMatch
    }

    private func anyElement(_ label: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    private func enableSpeech() {
        let menu = anyElement("打开菜单")
        XCTAssertTrue(menu.waitForExistence(timeout: 10))
        menu.tap()
        let toggle = app.switches["声音"].firstMatch
        XCTAssertTrue(toggle.waitForExistence(timeout: 5))
        if (toggle.value as? String) == "0" { toggle.tap() }
        XCTAssertEqual(toggle.value as? String, "1")
        anyElement("关闭菜单").tap()
    }

    private func waitForNativeStatus(_ text: String, timeout: TimeInterval) -> Bool {
        app.staticTexts[text].waitForExistence(timeout: timeout)
    }

    private func waitForNativeStatusPrefix(_ prefix: String, timeout: TimeInterval) -> Bool {
        let predicate = NSPredicate(format: "label BEGINSWITH %@", prefix)
        return app.staticTexts.matching(predicate).firstMatch.waitForExistence(timeout: timeout)
    }

    private func attach(_ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    func testNativeReadingStartsAndEnds() throws {
        submit("木")
        let reading = app.buttons["播放读音 mù"].firstMatch
        XCTAssertTrue(reading.waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["4 笔"].waitForExistence(timeout: 5))
        reading.tap()

        XCTAssertTrue(waitForNativeStatus("原生音频已开始 reading-a3dfdfd3c4c8", timeout: 10))
        XCTAssertTrue(waitForNativeStatus("原生音频已结束 reading-a3dfdfd3c4c8", timeout: 8))
        XCTAssertFalse(app.staticTexts["读音暂时无法播放，请重试"].exists)
    }

    func testNativeHengPlaybackIsCancelledByBackground() throws {
        enableSpeech()
        submit("木")
        XCTAssertTrue(app.staticTexts["4 笔"].waitForExistence(timeout: 15))
        let play = app.buttons["播放"].firstMatch
        XCTAssertTrue(play.waitForExistence(timeout: 5))
        play.tap()
        XCTAssertTrue(waitForNativeStatusPrefix("原生音频已开始 stroke-", timeout: 10))
        XCUIDevice.shared.press(.home)
        app.activate()

        XCTAssertTrue(waitForNativeStatusPrefix("原生音频已取消 stroke-", timeout: 10))
        XCTAssertFalse(anyElement("播放").exists)
        // activate() 后 WebView 可能回到首页（实测），因此不对“继续／重播”做强制断言。
        XCTAssertFalse(app.staticTexts["声音未能启用，可静音继续"].exists)
    }

    func testRapidQueryCancelsPreviousNativeSession() throws {
        enableSpeech()
        submit("木人")
        XCTAssertTrue(app.staticTexts["4 笔"].waitForExistence(timeout: 15))
        let play = app.buttons["播放"].firstMatch
        XCTAssertTrue(play.waitForExistence(timeout: 5))
        let reopen = reopenQuery()
        XCTAssertTrue(reopen.waitForExistence(timeout: 5))
        play.tap()
        XCTAssertTrue(waitForNativeStatus("原生音频已开始 stroke-f8c6e3e86baa", timeout: 10))
        reopen.tap()

        submit("人木", clearingExistingInput: true)
        XCTAssertTrue(anyElement("人，完整字形").waitForExistence(timeout: 15))
        XCTAssertTrue(waitForNativeStatus("原生音频已取消 stroke-f8c6e3e86baa", timeout: 5))
        XCTAssertFalse(app.staticTexts["原生音频已结束 stroke-f8c6e3e86baa"].waitForExistence(timeout: 2))
        XCTAssertFalse(app.staticTexts["读音暂时无法播放，请重试"].exists)
        XCTAssertFalse(app.staticTexts["声音未能启用，可静音继续"].exists)
    }

    func testOtherReadingUsesNativeAudio() throws {
        submit("继")
        XCTAssertTrue(app.staticTexts["10 笔"].waitForExistence(timeout: 15))
        let reading = app.buttons["播放读音 jì"].firstMatch
        XCTAssertTrue(reading.waitForExistence(timeout: 10))
        reading.tap()

        XCTAssertTrue(waitForNativeStatus("原生音频已开始 reading-e9a7d240e80b", timeout: 10))
        XCTAssertTrue(waitForNativeStatus("原生音频已结束 reading-e9a7d240e80b", timeout: 8))
        XCTAssertFalse(app.staticTexts["读音暂时无法播放，请重试"].exists)
    }

    func testDoubleTapLessonDoesNotZoom() throws {
        submit("木")
        let glyph = anyElement("木，完整字形")
        XCTAssertTrue(glyph.waitForExistence(timeout: 15))
        let before = glyph.frame
        attach("double-tap-before")
        glyph.doubleTap()
        Thread.sleep(forTimeInterval: 0.8)
        let after = glyph.frame
        print("DOUBLETAP before=\(before) after=\(after)")
        XCTAssertEqual(after.minX, before.minX, accuracy: 1)
        XCTAssertEqual(after.minY, before.minY, accuracy: 1)
        XCTAssertEqual(after.width, before.width, accuracy: 1)
        XCTAssertEqual(after.height, before.height, accuracy: 1)
        attach("double-tap-after")
    }

    func testSafeAreaLayoutAndNativeShareVisibility() throws {
        let menu = anyElement("打开菜单")
        XCTAssertTrue(menu.waitForExistence(timeout: 10))
        print("SAFEAREA home menu minY=\(menu.frame.minY)")
        XCTAssertGreaterThanOrEqual(menu.frame.minY, 44)
        attach("safe-area-home")

        submit("木")
        XCTAssertTrue(app.staticTexts["4 笔"].waitForExistence(timeout: 15))
        let reading = app.buttons["播放读音 mù"].firstMatch
        XCTAssertTrue(reading.waitForExistence(timeout: 10))
        print("SAFEAREA lesson reading minY=\(reading.frame.minY)")
        XCTAssertGreaterThanOrEqual(reading.frame.minY, 44)
        attach("safe-area-lesson")

        let reopen = reopenQuery()
        XCTAssertTrue(reopen.waitForExistence(timeout: 5))
        reopen.tap()
        let cancel = app.buttons["取消"].firstMatch
        XCTAssertTrue(cancel.waitForExistence(timeout: 5))
        print("SAFEAREA search dialog cancel minY=\(cancel.frame.minY)")
        XCTAssertGreaterThanOrEqual(cancel.frame.minY, 44)
        attach("safe-area-search-dialog")
        cancel.tap()

        let lessonMenu = anyElement("打开菜单")
        XCTAssertTrue(lessonMenu.waitForExistence(timeout: 5))
        lessonMenu.tap()
        XCTAssertFalse(anyElement("分享").exists)
    }

    func testTraditionalDanShowsReadingAndStrokeNames() throws {
        submit("膽")
        XCTAssertTrue(app.buttons["播放读音 dǎn"].firstMatch.waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["17 笔"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["暂缺"].exists)

        let play = app.buttons["播放"].firstMatch
        XCTAssertTrue(play.waitForExistence(timeout: 5))
        play.tap()
        XCTAssertTrue(app.staticTexts["1 / 17 笔"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts["撇"].waitForExistence(timeout: 5))
        XCTAssertTrue(waitForNativeStatusPrefix("原生音频已开始 stroke-", timeout: 10))
        XCTAssertFalse(app.staticTexts["读音暂时无法播放，请重试"].exists)
        attach("traditional-dan")
    }
}
