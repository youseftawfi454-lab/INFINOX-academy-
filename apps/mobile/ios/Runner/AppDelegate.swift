import UIKit
import Flutter

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterStreamHandler {
    private let methodChannelName = "infinox.academy/screen_security"
    private let eventChannelName = "infinox.academy/screen_capture_events"

    private var secureModeEnabled = false
    private var eventSink: FlutterEventSink?
    private var privacyBlurOverlay: UIView?

    override func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        GeneratedPluginRegistrant.register(with: self)

        if let controller = window?.rootViewController as? FlutterViewController {
            let methodChannel = FlutterMethodChannel(
                name: methodChannelName,
                binaryMessenger: controller.binaryMessenger
            )

            methodChannel.setMethodCallHandler { [weak self] call, result in
                guard let self = self else { return }
                switch call.method {
                case "enableSecureMode":
                    self.secureModeEnabled = true
                    self.updateCaptureShieldIfNeeded()
                    result(true)
                case "disableSecureMode":
                    self.secureModeEnabled = false
                    self.removePrivacyOverlay()
                    result(true)
                case "isScreenCaptured":
                    if #available(iOS 11.0, *) {
                        result(UIScreen.main.isCaptured)
                    } else {
                        result(false)
                    }
                case "isSecureModeEnabled":
                    result(self.secureModeEnabled)
                default:
                    result(FlutterMethodNotImplemented)
                }
            }

            let eventChannel = FlutterEventChannel(
                name: eventChannelName,
                binaryMessenger: controller.binaryMessenger
            )
            eventChannel.setStreamHandler(self)
        }

        if #available(iOS 11.0, *) {
            NotificationCenter.default.addObserver(
                self,
                selector: #selector(handleScreenCaptureChange),
                name: UIScreen.capturedDidChangeNotification,
                object: nil
            )
        }

        return super.application(application, didFinishLaunchingWithOptions: launchOptions)
    }

    func onListen(withArguments arguments: Any?, eventSink events: @escaping FlutterEventSink) -> FlutterError? {
        self.eventSink = events
        if #available(iOS 11.0, *) {
            events(UIScreen.main.isCaptured)
        }
        return nil
    }

    func onCancel(withArguments arguments: Any?) -> FlutterError? {
        self.eventSink = nil
        return nil
    }

    @objc private func handleScreenCaptureChange() {
        if #available(iOS 11.0, *) {
            let captured = UIScreen.main.isCaptured
            eventSink?(captured)
            if captured && secureModeEnabled {
                showPrivacyOverlay(message: "Content hidden during screen recording or mirroring")
            } else if !captured {
                removePrivacyOverlay()
            }
        }
    }

    override func applicationWillResignActive(_ application: UIApplication) {
        super.applicationWillResignActive(application)
        if secureModeEnabled {
            showPrivacyOverlay(message: "INFINOX Academy — Protected Content")
        }
    }

    override func applicationDidBecomeActive(_ application: UIApplication) {
        super.applicationDidBecomeActive(application)
        updateCaptureShieldIfNeeded()
    }

    private func updateCaptureShieldIfNeeded() {
        if #available(iOS 11.0, *), UIScreen.main.isCaptured && secureModeEnabled {
            showPrivacyOverlay(message: "Content hidden during screen recording or mirroring")
        } else {
            removePrivacyOverlay()
        }
    }

    private func showPrivacyOverlay(message: String) {
        guard let targetWindow = window else { return }
        if privacyBlurOverlay != nil { return }

        let container = UIView(frame: targetWindow.bounds)
        container.backgroundColor = UIColor.black
        container.autoresizingMask = [.flexibleWidth, .flexibleHeight]

        let label = UILabel()
        label.text = message
        label.textColor = UIColor(red: 245.0/255.0, green: 196.0/255.0, blue: 0.0/255.0, alpha: 1.0)
        label.font = UIFont.systemFont(ofSize: 16, weight: .semibold)
        label.textAlignment = .center
        label.numberOfLines = 0
        label.translatesAutoresizingMaskIntoConstraints = false

        container.addSubview(label)
        NSLayoutConstraint.activate([
            label.centerXAnchor.constraint(equalTo: container.centerXAnchor),
            label.centerYAnchor.constraint(equalTo: container.centerYAnchor),
            label.leadingAnchor.constraint(greaterThanOrEqualTo: container.leadingAnchor, constant: 32),
            label.trailingAnchor.constraint(lessThanOrEqualTo: container.trailingAnchor, constant: -32)
        ])

        targetWindow.addSubview(container)
        privacyBlurOverlay = container
    }

    private func removePrivacyOverlay() {
        privacyBlurOverlay?.removeFromSuperview()
        privacyBlurOverlay = nil
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }
}
