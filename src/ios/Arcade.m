// SPDX-License-Identifier: MPL-2.0
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

@interface ArcadeController : UIViewController <WKNavigationDelegate, WKScriptMessageHandler>
@property(nonatomic, strong) WKWebView *player;
@property(nonatomic, strong) NSURL *gameURL;
@end

@implementation ArcadeController
- (void)viewDidLoad {
    [super viewDidLoad];
    self.view.backgroundColor = [UIColor colorWithRed:16.0/255 green:21.0/255 blue:35.0/255 alpha:1];
    self.gameURL = [[NSBundle mainBundle] URLForResource:@"game" withExtension:@"html"];
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    config.allowsInlineMediaPlayback = YES;
    NSURL *smoke = [[NSBundle mainBundle] URLForResource:@"simulator-check" withExtension:@"js"];
#if TARGET_OS_SIMULATOR
    if (smoke && [[[NSProcessInfo processInfo] arguments] containsObject:@"--arcade-smoke"]) {
        NSString *script = [NSString stringWithContentsOfURL:smoke encoding:NSUTF8StringEncoding error:NULL];
        [config.userContentController addScriptMessageHandler:self name:@"arcadeSmoke"];
        [config.userContentController addUserScript:[[WKUserScript alloc] initWithSource:script
            injectionTime:WKUserScriptInjectionTimeAtDocumentEnd forMainFrameOnly:YES]];
    }
#else
    (void)smoke;
#endif
    self.player = [[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
    self.player.opaque = NO;
    self.player.backgroundColor = UIColor.clearColor;
    self.player.translatesAutoresizingMaskIntoConstraints = NO;
    self.player.navigationDelegate = self;
    [self.view addSubview:self.player];
    UILayoutGuide *safe = self.view.safeAreaLayoutGuide;
    [NSLayoutConstraint activateConstraints:@[
        [self.player.leadingAnchor constraintEqualToAnchor:safe.leadingAnchor],
        [self.player.trailingAnchor constraintEqualToAnchor:safe.trailingAnchor],
        [self.player.topAnchor constraintEqualToAnchor:safe.topAnchor],
        [self.player.bottomAnchor constraintEqualToAnchor:safe.bottomAnchor]
    ]];
    [self.player loadFileURL:self.gameURL allowingReadAccessToURL:self.gameURL];
}

- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action
    decisionHandler:(void (^)(WKNavigationActionPolicy))decision {
    (void)webView;
    decision([action.request.URL isEqual:self.gameURL] ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}

- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message {
    (void)controller;
    NSLog(@"ArcadeSmoke %@", message.body);
}
@end

@interface ArcadeDelegate : UIResponder <UIApplicationDelegate>
@property(nonatomic, strong) UIWindow *window;
@end
@implementation ArcadeDelegate
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options {
    (void)application;
    (void)options;
    self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
    self.window.rootViewController = [ArcadeController new];
    [self.window makeKeyAndVisible];
    return YES;
}
@end

int main(int argc, char **argv) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass([ArcadeDelegate class]));
    }
}
