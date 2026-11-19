import XCTest

final class AppUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launch()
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
        app.buttons.matching(NSPredicate(format: "label CONTAINS '查询'")).firstMatch.tap()
    }

    func testQueryNativeAudioAndBackgroundCancellation() throws {
        let continueButton = app.buttons["Continue"].firstMatch
        if continueButton.waitForExistence(timeout: 1) { continueButton.tap() }
        submit("木")

        let reading = app.buttons["播放读音 mù"].firstMatch
        XCTAssertTrue(reading.waitForExistence(timeout: 15))
        XCTAssertTrue(app.staticTexts["4 笔"].waitForExistence(timeout: 5))
        reading.tap()
        XCUIDevice.shared.press(.home)
        app.activate()
        XCTAssertFalse(app.staticTexts["读音暂时无法播放，请重试"].exists)

        reading.tap()
        Thread.sleep(forTimeInterval: 1)
        XCTAssertFalse(app.staticTexts["读音暂时无法播放，请重试"].exists)

        let play = app.buttons["播放"].firstMatch
        XCTAssertTrue(play.waitForExistence(timeout: 5))
        play.tap()
        let pause = app.buttons["暂停"].firstMatch
        XCTAssertTrue(pause.waitForExistence(timeout: 5))
        XCUIDevice.shared.press(.home)
        app.activate()
        let stopped = app.buttons.matching(NSPredicate(format: "label IN {'播放', '继续', '重播'}")).firstMatch
        XCTAssertTrue(stopped.waitForExistence(timeout: 10))
        XCTAssertFalse(app.staticTexts["声音未能启用，可静音继续"].exists)
        XCTAssertFalse(app.staticTexts["读音暂时无法播放，请重试"].exists)
    }

    func testRapidQueryCancelsPreviousSession() throws {
        let continueButton = app.buttons["Continue"].firstMatch
        if continueButton.waitForExistence(timeout: 1) { continueButton.tap() }
        submit("木人")

        let reading = app.buttons["播放读音 mù"].firstMatch
        XCTAssertTrue(reading.waitForExistence(timeout: 15))
        reading.tap()
        let reopen = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS '重新查询'")).firstMatch
        XCTAssertTrue(reopen.waitForExistence(timeout: 5))
        reopen.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        submit("人木", clearingExistingInput: true)

        XCTAssertTrue(app.staticTexts["人，2 笔"].waitForExistence(timeout: 15))
        XCTAssertFalse(app.staticTexts["读音暂时无法播放，请重试"].exists)
        XCTAssertFalse(app.staticTexts["声音未能启用，可静音继续"].exists)
    }

    func testUnsupportedAudioFailsWithoutWebFallback() throws {
        let continueButton = app.buttons["Continue"].firstMatch
        if continueButton.waitForExistence(timeout: 1) { continueButton.tap() }
        submit("人")

        XCTAssertTrue(app.staticTexts["2 笔"].waitForExistence(timeout: 15))
        let play = app.buttons["播放"].firstMatch
        XCTAssertTrue(play.waitForExistence(timeout: 5))
        play.tap()

        let warning = app.staticTexts.matching(NSPredicate(format: "label CONTAINS '原生音频 Pilot 暂未收录'")).firstMatch
        XCTAssertTrue(warning.waitForExistence(timeout: 10))
        XCTAssertFalse(app.staticTexts["声音未能启用，可静音继续"].exists)
    }
}
