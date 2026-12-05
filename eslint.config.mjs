// Zero-dependency ESLint 9 flat configuration (no package.json / node_modules in repo).
// Global tables are derived from globals@16.5.0 (nodeBuiltin, node, and browser).

const NODE_BUILTIN_GLOBALS = `
  AbortController AbortSignal Blob BroadcastChannel Buffer ByteLengthQueuingStrategy CloseEvent
  CompressionStream CountQueuingStrategy Crypto CryptoKey CustomEvent DOMException
  DecompressionStream ErrorEvent Event EventTarget File FormData Headers MessageChannel
  MessageEvent MessagePort Navigator Performance PerformanceEntry PerformanceMark
  PerformanceMeasure PerformanceObserver PerformanceObserverEntryList PerformanceResourceTiming
  QuotaExceededError ReadableByteStreamController ReadableStream ReadableStreamBYOBReader
  ReadableStreamBYOBRequest ReadableStreamDefaultController ReadableStreamDefaultReader Request
  Response Storage SubtleCrypto Temporal TextDecoder TextDecoderStream TextEncoder
  TextEncoderStream TransformStream TransformStreamDefaultController URL URLPattern
  URLSearchParams WebAssembly WebSocket WritableStream WritableStreamDefaultController
  WritableStreamDefaultWriter atob btoa clearImmediate clearInterval clearTimeout console crypto
  fetch global localStorage navigator performance process queueMicrotask sessionStorage
  setImmediate setInterval setTimeout structuredClone
`;

const BROWSER_READONLY_GLOBALS = `
  AI AICreateMonitor AITextSession AbortController AbortSignal AbsoluteOrientationSensor
  AbstractRange Accelerometer AnalyserNode Animation AnimationEffect AnimationEvent
  AnimationPlaybackEvent AnimationTimeline Attr Audio AudioBuffer AudioBufferSourceNode
  AudioContext AudioData AudioDecoder AudioDestinationNode AudioEncoder AudioListener AudioNode
  AudioParam AudioParamMap AudioPlaybackStats AudioProcessingEvent AudioScheduledSourceNode
  AudioSinkInfo AudioWorklet AudioWorkletNode AuthenticatorAssertionResponse
  AuthenticatorAttestationResponse AuthenticatorResponse BackgroundFetchManager
  BackgroundFetchRecord BackgroundFetchRegistration BarProp BarcodeDetector BaseAudioContext
  BatteryManager BeforeUnloadEvent BiquadFilterNode Blob BlobEvent Bluetooth
  BluetoothCharacteristicProperties BluetoothDevice BluetoothRemoteGATTCharacteristic
  BluetoothRemoteGATTDescriptor BluetoothRemoteGATTServer BluetoothRemoteGATTService BluetoothUUID
  BroadcastChannel BrowserCaptureMediaStreamTrack ByteLengthQueuingStrategy CDATASection
  CSPViolationReportBody CSS CSSAnimation CSSConditionRule CSSContainerRule CSSCounterStyleRule
  CSSFontFaceDescriptors CSSFontFaceRule CSSFontFeatureValuesRule CSSFontPaletteValuesRule
  CSSFunctionDeclarations CSSFunctionDescriptors CSSFunctionRule CSSGroupingRule CSSImageValue
  CSSImportRule CSSKeyframeRule CSSKeyframesRule CSSKeywordValue CSSLayerBlockRule
  CSSLayerStatementRule CSSMarginRule CSSMathClamp CSSMathInvert CSSMathMax CSSMathMin
  CSSMathNegate CSSMathProduct CSSMathSum CSSMathValue CSSMatrixComponent CSSMediaRule
  CSSNamespaceRule CSSNestedDeclarations CSSNumericArray CSSNumericValue CSSPageDescriptors
  CSSPageRule CSSPerspective CSSPositionTryDescriptors CSSPositionTryRule CSSPositionValue
  CSSPropertyRule CSSPseudoElement CSSRotate CSSRule CSSRuleList CSSScale CSSScopeRule CSSSkew
  CSSSkewX CSSSkewY CSSStartingStyleRule CSSStyleDeclaration CSSStyleProperties CSSStyleRule
  CSSStyleSheet CSSStyleValue CSSSupportsRule CSSTransformComponent CSSTransformValue
  CSSTransition CSSTranslate CSSUnitValue CSSUnparsedValue CSSVariableReferenceValue
  CSSViewTransitionRule Cache CacheStorage CanvasCaptureMediaStream CanvasCaptureMediaStreamTrack
  CanvasGradient CanvasPattern CanvasRenderingContext2D CaptureController CaretPosition
  ChannelMergerNode ChannelSplitterNode ChapterInformation CharacterBoundsUpdateEvent
  CharacterData Clipboard ClipboardChangeEvent ClipboardEvent ClipboardItem CloseEvent
  CloseWatcher CommandEvent Comment CompositionEvent CompressionStream ConstantSourceNode
  ContentVisibilityAutoStateChangeEvent ConvolverNode CookieChangeEvent CookieDeprecationLabel
  CookieStore CookieStoreManager CountQueuingStrategy CrashReportContext CreateMonitor Credential
  CredentialsContainer CropTarget Crypto CryptoKey CustomElementRegistry CustomEvent
  CustomStateSet DOMError DOMException DOMImplementation DOMMatrix DOMMatrixReadOnly DOMParser
  DOMPoint DOMPointReadOnly DOMQuad DOMRect DOMRectList DOMRectReadOnly DOMStringList DOMStringMap
  DOMTokenList DataTransfer DataTransferItem DataTransferItemList DecompressionStream DelayNode
  DelegatedInkTrailPresenter DeviceMotionEvent DeviceMotionEventAcceleration
  DeviceMotionEventRotationRate DeviceOrientationEvent DevicePosture DigitalCredential Document
  DocumentFragment DocumentPictureInPicture DocumentPictureInPictureEvent DocumentTimeline
  DocumentType DragEvent DynamicsCompressorNode EditContext Element ElementInternals
  EncodedAudioChunk EncodedVideoChunk ErrorEvent Event EventCounts EventSource EventTarget
  External EyeDropper FeaturePolicy FederatedCredential Fence FencedFrameConfig FetchLaterResult
  File FileList FileReader FileSystem FileSystemDirectoryEntry FileSystemDirectoryHandle
  FileSystemDirectoryReader FileSystemEntry FileSystemFileEntry FileSystemFileHandle
  FileSystemHandle FileSystemObserver FileSystemWritableFileStream FocusEvent FontData FontFace
  FontFaceSet FontFaceSetLoadEvent FormData FormDataEvent FragmentDirective GPU GPUAdapter
  GPUAdapterInfo GPUBindGroup GPUBindGroupLayout GPUBuffer GPUBufferUsage GPUCanvasContext
  GPUColorWrite GPUCommandBuffer GPUCommandEncoder GPUCompilationInfo GPUCompilationMessage
  GPUComputePassEncoder GPUComputePipeline GPUDevice GPUDeviceLostInfo GPUError GPUExternalTexture
  GPUInternalError GPUMapMode GPUOutOfMemoryError GPUPipelineError GPUPipelineLayout GPUQuerySet
  GPUQueue GPURenderBundle GPURenderBundleEncoder GPURenderPassEncoder GPURenderPipeline
  GPUSampler GPUShaderModule GPUShaderStage GPUSupportedFeatures GPUSupportedLimits GPUTexture
  GPUTextureUsage GPUTextureView GPUUncapturedErrorEvent GPUValidationError GainNode Gamepad
  GamepadAxisMoveEvent GamepadButton GamepadButtonEvent GamepadEvent GamepadHapticActuator
  GamepadPose Geolocation GeolocationCoordinates GeolocationPosition GeolocationPositionError
  GravitySensor Gyroscope HID HIDConnectionEvent HIDDevice HIDInputReportEvent HTMLAllCollection
  HTMLAnchorElement HTMLAreaElement HTMLAudioElement HTMLBRElement HTMLBaseElement HTMLBodyElement
  HTMLButtonElement HTMLCanvasElement HTMLCollection HTMLDListElement HTMLDataElement
  HTMLDataListElement HTMLDetailsElement HTMLDialogElement HTMLDirectoryElement HTMLDivElement
  HTMLDocument HTMLElement HTMLEmbedElement HTMLFencedFrameElement HTMLFieldSetElement
  HTMLFontElement HTMLFormControlsCollection HTMLFormElement HTMLFrameElement HTMLFrameSetElement
  HTMLGeolocationElement HTMLHRElement HTMLHeadElement HTMLHeadingElement HTMLHtmlElement
  HTMLIFrameElement HTMLImageElement HTMLInputElement HTMLLIElement HTMLLabelElement
  HTMLLegendElement HTMLLinkElement HTMLMapElement HTMLMarqueeElement HTMLMediaElement
  HTMLMenuElement HTMLMetaElement HTMLMeterElement HTMLModElement HTMLOListElement
  HTMLObjectElement HTMLOptGroupElement HTMLOptionElement HTMLOptionsCollection HTMLOutputElement
  HTMLParagraphElement HTMLParamElement HTMLPictureElement HTMLPreElement HTMLProgressElement
  HTMLQuoteElement HTMLScriptElement HTMLSelectElement HTMLSelectedContentElement HTMLSlotElement
  HTMLSourceElement HTMLSpanElement HTMLStyleElement HTMLTableCaptionElement HTMLTableCellElement
  HTMLTableColElement HTMLTableElement HTMLTableRowElement HTMLTableSectionElement
  HTMLTemplateElement HTMLTextAreaElement HTMLTimeElement HTMLTitleElement HTMLTrackElement
  HTMLUListElement HTMLUnknownElement HTMLUserMediaElement HTMLVideoElement HashChangeEvent
  Headers Highlight HighlightRegistry History IDBCursor IDBCursorWithValue IDBDatabase IDBFactory
  IDBIndex IDBKeyRange IDBObjectStore IDBOpenDBRequest IDBRecord IDBRequest IDBTransaction
  IDBVersionChangeEvent IIRFilterNode IdentityCredential IdentityCredentialError IdentityProvider
  IdleDeadline IdleDetector Image ImageBitmap ImageBitmapRenderingContext ImageCapture ImageData
  ImageDecoder ImageTrack ImageTrackList Ink InputDeviceCapabilities InputDeviceInfo InputEvent
  IntegrityViolationReportBody InteractionContentfulPaint InterestEvent IntersectionObserver
  IntersectionObserverEntry Keyboard KeyboardEvent KeyboardLayoutMap KeyframeEffect
  LanguageDetector LanguageModel LargestContentfulPaint LaunchParams LaunchQueue LayoutShift
  LayoutShiftAttribution LinearAccelerationSensor Location Lock LockManager MIDIAccess
  MIDIConnectionEvent MIDIInput MIDIInputMap MIDIMessageEvent MIDIOutput MIDIOutputMap MIDIPort
  MathMLElement MediaCapabilities MediaCapabilitiesInfo MediaDeviceInfo MediaDevices
  MediaElementAudioSourceNode MediaEncryptedEvent MediaError MediaKeyError MediaKeyMessageEvent
  MediaKeySession MediaKeyStatusMap MediaKeySystemAccess MediaKeys MediaList MediaMetadata
  MediaQueryList MediaQueryListEvent MediaRecorder MediaRecorderErrorEvent MediaSession
  MediaSource MediaSourceHandle MediaStream MediaStreamAudioDestinationNode
  MediaStreamAudioSourceNode MediaStreamEvent MediaStreamTrack MediaStreamTrackAudioSourceNode
  MediaStreamTrackAudioStats MediaStreamTrackEvent MediaStreamTrackGenerator
  MediaStreamTrackProcessor MediaStreamTrackVideoStats MessageChannel MessageEvent MessagePort
  MimeType MimeTypeArray ModelContext ModelGenericSession ModelManager MouseEvent MutationEvent
  MutationObserver MutationRecord NamedNodeMap NavigateEvent Navigation NavigationActivation
  NavigationCurrentEntryChangeEvent NavigationDestination NavigationHistoryEntry
  NavigationPrecommitController NavigationPreloadManager NavigationTransition Navigator
  NavigatorLogin NavigatorManagedData NavigatorUAData NetworkInformation Node NodeFilter
  NodeIterator NodeList NotRestoredReasonDetails NotRestoredReasons Notification NotifyPaintEvent
  OTPCredential Observable OfflineAudioCompletionEvent OfflineAudioContext OffscreenCanvas
  OffscreenCanvasRenderingContext2D Option OrientationSensor Origin OscillatorNode
  OverconstrainedError PERSISTENT PageRevealEvent PageSwapEvent PageTransitionEvent PannerNode
  PasswordCredential Path2D PaymentAddress PaymentManager PaymentMethodChangeEvent PaymentRequest
  PaymentRequestUpdateEvent PaymentResponse Performance PerformanceElementTiming PerformanceEntry
  PerformanceEventTiming PerformanceLongAnimationFrameTiming PerformanceLongTaskTiming
  PerformanceMark PerformanceMarkConditional PerformanceMeasure PerformanceNavigation
  PerformanceNavigationTiming PerformanceObserver PerformanceObserverEntryList
  PerformancePaintTiming PerformanceResourceTiming PerformanceScriptTiming PerformanceServerTiming
  PerformanceSoftNavigation PerformanceTiming PerformanceTimingConfidence PeriodicSyncManager
  PeriodicWave PermissionStatus Permissions PermissionsPolicy PictureInPictureEvent
  PictureInPictureWindow Plugin PluginArray PointerEvent PopStateEvent Presentation
  PresentationAvailability PresentationConnection PresentationConnectionAvailableEvent
  PresentationConnectionCloseEvent PresentationConnectionList PresentationReceiver
  PresentationRequest PressureObserver PressureRecord ProcessingInstruction Profiler ProgressEvent
  PromiseRejectionEvent ProtectedAudience PublicKeyCredential PushManager PushSubscription
  PushSubscriptionOptions QuotaExceededError RTCCertificate RTCDTMFSender RTCDTMFToneChangeEvent
  RTCDataChannel RTCDataChannelEvent RTCDtlsTransport RTCEncodedAudioFrame RTCEncodedVideoFrame
  RTCError RTCErrorEvent RTCIceCandidate RTCIceCandidatePair RTCIceTransport RTCPeerConnection
  RTCPeerConnectionIceErrorEvent RTCPeerConnectionIceEvent RTCRtpReceiver RTCRtpScriptTransform
  RTCRtpSender RTCRtpTransceiver RTCSctpTransport RTCSessionDescription RTCStatsReport
  RTCTrackEvent RadioNodeList Range ReadableByteStreamController ReadableStream
  ReadableStreamBYOBReader ReadableStreamBYOBRequest ReadableStreamDefaultController
  ReadableStreamDefaultReader RelativeOrientationSensor RemotePlayback ReportBody
  ReportingObserver Request ResizeObserver ResizeObserverEntry ResizeObserverSize Response
  RestrictionTarget SVGAElement SVGAngle SVGAnimateElement SVGAnimateMotionElement
  SVGAnimateTransformElement SVGAnimatedAngle SVGAnimatedBoolean SVGAnimatedEnumeration
  SVGAnimatedInteger SVGAnimatedLength SVGAnimatedLengthList SVGAnimatedNumber
  SVGAnimatedNumberList SVGAnimatedPreserveAspectRatio SVGAnimatedRect SVGAnimatedString
  SVGAnimatedTransformList SVGAnimationElement SVGCircleElement SVGClipPathElement
  SVGComponentTransferFunctionElement SVGDefsElement SVGDescElement SVGElement SVGEllipseElement
  SVGFEBlendElement SVGFEColorMatrixElement SVGFEComponentTransferElement SVGFECompositeElement
  SVGFEConvolveMatrixElement SVGFEDiffuseLightingElement SVGFEDisplacementMapElement
  SVGFEDistantLightElement SVGFEDropShadowElement SVGFEFloodElement SVGFEFuncAElement
  SVGFEFuncBElement SVGFEFuncGElement SVGFEFuncRElement SVGFEGaussianBlurElement SVGFEImageElement
  SVGFEMergeElement SVGFEMergeNodeElement SVGFEMorphologyElement SVGFEOffsetElement
  SVGFEPointLightElement SVGFESpecularLightingElement SVGFESpotLightElement SVGFETileElement
  SVGFETurbulenceElement SVGFilterElement SVGForeignObjectElement SVGGElement SVGGeometryElement
  SVGGradientElement SVGGraphicsElement SVGImageElement SVGLength SVGLengthList SVGLineElement
  SVGLinearGradientElement SVGMPathElement SVGMarkerElement SVGMaskElement SVGMatrix
  SVGMetadataElement SVGNumber SVGNumberList SVGPathElement SVGPatternElement SVGPoint
  SVGPointList SVGPolygonElement SVGPolylineElement SVGPreserveAspectRatio
  SVGRadialGradientElement SVGRect SVGRectElement SVGSVGElement SVGScriptElement SVGSetElement
  SVGStopElement SVGStringList SVGStyleElement SVGSwitchElement SVGSymbolElement SVGTSpanElement
  SVGTextContentElement SVGTextElement SVGTextPathElement SVGTextPositioningElement
  SVGTitleElement SVGTransform SVGTransformList SVGUnitTypes SVGUseElement SVGViewElement
  Sanitizer Scheduler Scheduling Screen ScreenDetailed ScreenDetails ScreenOrientation
  ScriptProcessorNode ScrollTimeline SecurityPolicyViolationEvent Selection Sensor
  SensorErrorEvent Serial SerialPort ServiceWorker ServiceWorkerContainer
  ServiceWorkerRegistration ShadowRoot SharedStorage SharedStorageAppendMethod
  SharedStorageClearMethod SharedStorageDeleteMethod SharedStorageModifierMethod
  SharedStorageSetMethod SharedStorageWorklet SharedWorker SnapEvent SourceBuffer SourceBufferList
  SpeechGrammar SpeechGrammarList SpeechRecognition SpeechRecognitionErrorEvent
  SpeechRecognitionEvent SpeechRecognitionPhrase SpeechSynthesis SpeechSynthesisErrorEvent
  SpeechSynthesisEvent SpeechSynthesisUtterance SpeechSynthesisVoice StaticRange StereoPannerNode
  Storage StorageBucket StorageBucketManager StorageEvent StorageManager StylePropertyMap
  StylePropertyMapReadOnly StyleSheet StyleSheetList SubmitEvent Subscriber SubtleCrypto
  Summarizer SyncManager TEMPORARY TaskAttributionTiming TaskController TaskPriorityChangeEvent
  TaskSignal Temporal Text TextDecoder TextDecoderStream TextEncoder TextEncoderStream TextEvent
  TextFormat TextFormatUpdateEvent TextMetrics TextTrack TextTrackCue TextTrackCueList
  TextTrackList TextUpdateEvent TimeEvent TimeRanges TimelineTrigger TimelineTriggerRange
  TimelineTriggerRangeList ToggleEvent Touch TouchEvent TouchList TrackEvent TransformStream
  TransformStreamDefaultController TransitionEvent Translator TreeWalker TrustedHTML TrustedScript
  TrustedScriptURL TrustedTypePolicy TrustedTypePolicyFactory UIEvent URL URLPattern
  URLSearchParams USB USBAlternateInterface USBConfiguration USBConnectionEvent USBDevice
  USBEndpoint USBInTransferResult USBInterface USBIsochronousInTransferPacket
  USBIsochronousInTransferResult USBIsochronousOutTransferPacket USBIsochronousOutTransferResult
  USBOutTransferResult UserActivation VTTCue VTTRegion ValidityState VideoColorSpace VideoDecoder
  VideoEncoder VideoFrame VideoPlaybackQuality ViewTimeline ViewTransition ViewTransitionTypeSet
  Viewport VirtualKeyboard VirtualKeyboardGeometryChangeEvent VisibilityStateEntry VisualViewport
  WGSLLanguageFeatures WakeLock WakeLockSentinel WaveShaperNode WebAssembly WebGL2RenderingContext
  WebGLActiveInfo WebGLBuffer WebGLContextEvent WebGLFramebuffer WebGLObject WebGLProgram
  WebGLQuery WebGLRenderbuffer WebGLRenderingContext WebGLSampler WebGLShader
  WebGLShaderPrecisionFormat WebGLSync WebGLTexture WebGLTransformFeedback WebGLUniformLocation
  WebGLVertexArrayObject WebMCPEvent WebSocket WebSocketError WebSocketStream WebTransport
  WebTransportBidirectionalStream WebTransportDatagramDuplexStream WebTransportDatagramsWritable
  WebTransportError WebTransportReceiveStream WebTransportSendGroup WebTransportSendStream
  WheelEvent Window WindowControlsOverlay WindowControlsOverlayGeometryChangeEvent Worker Worklet
  WritableStream WritableStreamDefaultController WritableStreamDefaultWriter XMLDocument
  XMLHttpRequest XMLHttpRequestEventTarget XMLHttpRequestUpload XMLSerializer XPathEvaluator
  XPathExpression XPathResult XRAnchor XRAnchorSet XRBoundedReferenceSpace XRCPUDepthInformation
  XRCamera XRCompositionLayer XRCubeLayer XRCylinderLayer XRDOMOverlayState XRDepthInformation
  XREquirectLayer XRFrame XRHand XRHitTestResult XRHitTestSource XRInputSource XRInputSourceArray
  XRInputSourceEvent XRInputSourcesChangeEvent XRJointPose XRJointSpace XRLayer XRLayerEvent
  XRLightEstimate XRLightProbe XRPlane XRPlaneSet XRPose XRProjectionLayer XRQuadLayer XRRay
  XRReferenceSpace XRReferenceSpaceEvent XRRenderState XRRigidTransform XRSession XRSessionEvent
  XRSpace XRSubImage XRSystem XRTransientInputHitTestResult XRTransientInputHitTestSource XRView
  XRViewerPose XRViewport XRVisibilityMaskChangeEvent XRWebGLBinding XRWebGLDepthInformation
  XRWebGLLayer XRWebGLSubImage XSLTProcessor addEventListener ai alert atob blur btoa caches
  cancelAnimationFrame cancelIdleCallback clearInterval clearTimeout clientInformation close
  closed confirm console cookieStore crashReport createImageBitmap credentialless
  crossOriginIsolated crypto customElements devicePixelRatio dispatchEvent document
  documentPictureInPicture event external fence fetch fetchLater find focus frameElement frames
  getComputedStyle getScreenDetails getSelection history indexedDB innerHeight innerWidth
  isSecureContext launchQueue length localStorage locationbar matchMedia menubar model moveBy
  moveTo name navigation navigator offscreenBuffering open opener origin originAgentCluster
  outerHeight outerWidth pageXOffset pageYOffset parent performance personalbar postMessage print
  prompt queryLocalFonts queueMicrotask removeEventListener reportError requestAnimationFrame
  requestIdleCallback resizeBy resizeTo scheduler screen screenLeft screenTop screenX screenY
  scroll scrollBy scrollTo scrollX scrollY scrollbars self sessionStorage setInterval setTimeout
  sharedStorage showDirectoryPicker showOpenFilePicker showSaveFilePicker speechSynthesis status
  statusbar stop structuredClone styleMedia toolbar top trustedTypes viewport visualViewport when
  window
`;

const BROWSER_WRITABLE_GLOBALS = `
  location onabort onafterprint onanimationcancel onanimationend onanimationiteration
  onanimationstart onappinstalled onauxclick onbeforeinput onbeforeinstallprompt onbeforematch
  onbeforeprint onbeforetoggle onbeforeunload onbeforexrselect onblur oncancel oncanplay
  oncanplaythrough onchange onclick onclose oncommand oncontentvisibilityautostatechange
  oncontextlost oncontextmenu oncontextrestored oncopy oncuechange oncut ondblclick ondevicemotion
  ondeviceorientation ondeviceorientationabsolute ondrag ondragend ondragenter ondragleave
  ondragover ondragstart ondrop ondurationchange onemptied onended onerror onfocus onformdata
  ongamepadconnected ongamepaddisconnected ongotpointercapture onhashchange oninput oninvalid
  onkeydown onkeypress onkeyup onlanguagechange onload onloadeddata onloadedmetadata onloadstart
  onlostpointercapture onmessage onmessageerror onmousedown onmouseenter onmouseleave onmousemove
  onmouseout onmouseover onmouseup onmousewheel onoffline ononline onpagehide onpagereveal
  onpageshow onpageswap onpaste onpause onplay onplaying onpointercancel onpointerdown
  onpointerenter onpointerleave onpointermove onpointerout onpointerover onpointerrawupdate
  onpointerup onpopstate onprogress onratechange onrejectionhandled onreset onresize onscroll
  onscrollend onscrollsnapchange onscrollsnapchanging onsearch onsecuritypolicyviolation onseeked
  onseeking onselect onselectionchange onselectstart onslotchange onstalled onstorage onsubmit
  onsuspend ontimeupdate ontoggle ontransitioncancel ontransitionend ontransitionrun
  ontransitionstart onunhandledrejection onunload onvolumechange onwaiting onwheel
`;

function toGlobals(names, access) {
  return Object.fromEntries(
    names
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((name) => [name, access]),
  );
}

const nodeEsmGlobals = toGlobals(NODE_BUILTIN_GLOBALS, 'readonly');

const nodeCjsGlobals = {
  ...nodeEsmGlobals,
  __dirname: 'readonly',
  __filename: 'readonly',
  exports: 'writable',
  module: 'readonly',
  require: 'readonly',
};

const browserGlobals = {
  ...toGlobals(BROWSER_READONLY_GLOBALS, 'readonly'),
  ...toGlobals(BROWSER_WRITABLE_GLOBALS, 'writable'),
};

const recommendedRules = {
  'constructor-super': 'error',
  'for-direction': 'error',
  'getter-return': 'error',
  'no-async-promise-executor': 'error',
  'no-case-declarations': 'error',
  'no-class-assign': 'error',
  'no-compare-neg-zero': 'error',
  'no-cond-assign': 'error',
  'no-const-assign': 'error',
  'no-constant-binary-expression': 'error',
  'no-constant-condition': 'error',
  'no-control-regex': 'error',
  'no-debugger': 'error',
  'no-delete-var': 'error',
  'no-dupe-args': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-else-if': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-empty': 'error',
  'no-empty-character-class': 'error',
  'no-empty-pattern': 'error',
  'no-empty-static-block': 'error',
  'no-ex-assign': 'error',
  'no-extra-boolean-cast': 'error',
  'no-fallthrough': 'error',
  'no-func-assign': 'error',
  'no-global-assign': 'error',
  'no-import-assign': 'error',
  'no-invalid-regexp': 'error',
  'no-irregular-whitespace': 'error',
  'no-loss-of-precision': 'error',
  'no-misleading-character-class': 'error',
  'no-new-native-nonconstructor': 'error',
  'no-nonoctal-decimal-escape': 'error',
  'no-obj-calls': 'error',
  'no-octal': 'error',
  'no-prototype-builtins': 'error',
  'no-redeclare': 'error',
  'no-regex-spaces': 'error',
  'no-self-assign': 'error',
  'no-setter-return': 'error',
  'no-shadow-restricted-names': 'error',
  'no-sparse-arrays': 'error',
  'no-this-before-super': 'error',
  'no-undef': 'error',
  'no-unexpected-multiline': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',
  'no-unsafe-optional-chaining': 'error',
  'no-unused-labels': 'error',
  'no-unused-private-class-members': 'error',
  'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
  'no-useless-backreference': 'error',
  'no-useless-catch': 'error',
  'no-useless-escape': 'error',
  'no-with': 'error',
  'require-yield': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
  eqeqeq: ['warn', 'smart'],
  'no-var': 'error',
  'prefer-const': 'warn',
};

export default [
  {
    ignores: ['dock-scour/**', 'instances/**'],
  },
  {
    files: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2024,
    },
    rules: recommendedRules,
  },
  {
    files: ['**/*.js', '**/*.cjs'],
    ignores: ['scripts/kasm-viewer-size.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: nodeCjsGlobals,
    },
  },
  {
    files: ['scripts/kasm-viewer-size.js'],
    languageOptions: {
      sourceType: 'script',
      globals: browserGlobals,
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      sourceType: 'module',
      globals: nodeEsmGlobals,
    },
  },
];
