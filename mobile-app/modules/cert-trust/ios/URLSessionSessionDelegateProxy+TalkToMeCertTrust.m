#import <Foundation/Foundation.h>
#import <objc/runtime.h>

#import "TalkToMePinStore.h"

static void (*TalkToMeOriginalChallengeIMP)(
    id, SEL, NSURLSession *, NSURLSessionTask *, NSURLAuthenticationChallenge *, void (^)(NSURLSessionAuthChallengeDisposition, NSURLCredential *));

static void TalkToMeSwizzledChallenge(
    id self,
    SEL _cmd,
    NSURLSession *session,
    NSURLSessionTask *task,
    NSURLAuthenticationChallenge *challenge,
    void (^completionHandler)(NSURLSessionAuthChallengeDisposition, NSURLCredential *))
{
  if ([[TalkToMePinStore shared] handleChallenge:challenge completionHandler:completionHandler]) {
    return;
  }
  if (TalkToMeOriginalChallengeIMP) {
    TalkToMeOriginalChallengeIMP(self, _cmd, session, task, challenge, completionHandler);
    return;
  }
  completionHandler(NSURLSessionAuthChallengePerformDefaultHandling, nil);
}

static void TalkToMeProtectExceptionRedirects(Class cls)
{
  NSDictionary *ats = [NSBundle.mainBundle objectForInfoDictionaryKey:@"NSAppTransportSecurity"];
  NSDictionary *exceptions = ats[@"NSExceptionDomains"];
  if (!cls || exceptions.count == 0) {
    return;
  }

  SEL selector = @selector(URLSession:task:willPerformHTTPRedirection:newRequest:completionHandler:);
  Method method = class_getInstanceMethod(cls, selector);
  if (!method) {
    return;
  }

  typedef void (*RedirectIMP)(id, SEL, NSURLSession *, NSURLSessionTask *, NSHTTPURLResponse *,
                              NSURLRequest *, void (^)(NSURLRequest *));
  RedirectIMP original = (RedirectIMP)method_getImplementation(method);
  IMP replacement = imp_implementationWithBlock(^(
      id delegate, NSURLSession *session, NSURLSessionTask *task,
      NSHTTPURLResponse *response, NSURLRequest *request, void (^completionHandler)(NSURLRequest *)) {
    NSURL *url = request.URL;
    NSString *host = url.host.lowercaseString;
    if (host && [url.scheme.lowercaseString isEqualToString:@"http"] &&
        [exceptions[host][@"NSExceptionAllowsInsecureHTTPLoads"] boolValue]) {
      completionHandler(nil);
      return;
    }
    original(delegate, selector, session, task, response, request, completionHandler);
  });
  method_setImplementation(method, replacement);
}

void TalkToMeInstallExpoFetchTrust(void)
{
  static dispatch_once_t onceToken;
  dispatch_once(&onceToken, ^{
    TalkToMeProtectExceptionRedirects(NSClassFromString(@"RCTHTTPRequestHandler"));

    Class cls = NSClassFromString(@"URLSessionSessionDelegateProxy");
    if (!cls) {
      cls = NSClassFromString(@"ExpoModulesCore.URLSessionSessionDelegateProxy");
    }
    if (!cls) {
      cls = NSClassFromString(@"_TtC15ExpoModulesCore30URLSessionSessionDelegateProxy");
    }
    if (!cls) {
      return;
    }
    TalkToMeProtectExceptionRedirects(cls);
    SEL selector = @selector(URLSession:task:didReceiveChallenge:completionHandler:);
    Method method = class_getInstanceMethod(cls, selector);
    if (!method) {
      return;
    }
    TalkToMeOriginalChallengeIMP =
        (void (*)(id, SEL, NSURLSession *, NSURLSessionTask *, NSURLAuthenticationChallenge *, void (^)(NSURLSessionAuthChallengeDisposition, NSURLCredential *)))
            method_getImplementation(method);
    method_setImplementation(method, (IMP)TalkToMeSwizzledChallenge);
  });
}
