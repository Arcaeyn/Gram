// Builds App Store screenshots: matte black background, caption, and a raw simulator capture.
// Usage: swift Marketing/compose.swift <capture.png> <out.png> <width> <height> "<title>" "<subtitle>" [keep]
// keep (0-1, default 1): fraction of the capture to show from the top; the rest fades into the background.
import CoreGraphics
import CoreText
import Foundation
import ImageIO
import UniformTypeIdentifiers

let a = CommandLine.arguments
let (inPath, outPath) = (a[1], a[2])
let W = CGFloat(Double(a[3])!), H = CGFloat(Double(a[4])!)
let title = a[5], subtitle = a[6]
let keep = a.count > 7 ? CGFloat(Double(a[7])!) : 1
let k = W / 1320 // everything is designed at 1320 wide

let cs = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CGContext(data: nil, width: Int(W), height: Int(H), bitsPerComponent: 8, bytesPerRow: 0, space: cs,
                    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
// Matte black with a soft falloff and grain, matching the icon.
let bg = CGGradient(colorsSpace: cs, colors: [CGColor(red: 0.11, green: 0.11, blue: 0.115, alpha: 1),
                                               CGColor(red: 0.04, green: 0.04, blue: 0.045, alpha: 1)] as CFArray, locations: [0, 1])!
ctx.drawLinearGradient(bg, start: CGPoint(x: 0, y: H), end: CGPoint(x: 0, y: 0), options: [])
var rng = SystemRandomNumberGenerator()
for _ in 0..<Int(W * H / 40) {
    ctx.setFillColor(CGColor(gray: Bool.random(using: &rng) ? 1 : 0, alpha: 0.03))
    ctx.fill(CGRect(x: CGFloat.random(in: 0..<W, using: &rng), y: CGFloat.random(in: 0..<H, using: &rng), width: 2 * k, height: 2 * k))
}

func font(_ size: CGFloat, _ weight: CGFloat) -> CTFont {
    // The system UI font is SF Pro; ask for the weight through its variation axis.
    let base = CTFontCreateUIFontForLanguage(.system, size, nil)!
    let desc = CTFontDescriptorCreateCopyWithAttributes(CTFontCopyFontDescriptor(base),
        [kCTFontTraitsAttribute: [kCTFontWeightTrait: weight]] as CFDictionary)
    return CTFontCreateWithFontDescriptor(desc, size, nil)
}

/// Draws centered text whose top edge sits `top` points below the top of the canvas; returns its height.
@discardableResult
func text(_ s: String, size: CGFloat, weight: CGFloat, gray: CGFloat, top: CGFloat, maxWidth: CGFloat) -> CGFloat {
    var align = CTTextAlignment.center
    let para = withUnsafeBytes(of: &align) { raw in
        var setting = CTParagraphStyleSetting(spec: .alignment, valueSize: MemoryLayout<CTTextAlignment>.size, value: raw.baseAddress!)
        return CTParagraphStyleCreate(&setting, 1)
    }
    let attrs: [CFString: Any] = [
        kCTFontAttributeName: font(size, weight),
        kCTForegroundColorAttributeName: CGColor(gray: gray, alpha: 1),
        kCTParagraphStyleAttributeName: para,
        kCTKernAttributeName: -size * 0.012,
    ]
    let str = CFAttributedStringCreate(nil, s as CFString, attrs as CFDictionary)!
    let setter = CTFramesetterCreateWithAttributedString(str)
    let fit = CTFramesetterSuggestFrameSizeWithConstraints(setter, CFRange(), nil, CGSize(width: maxWidth, height: .greatestFiniteMagnitude), nil)
    let rect = CGRect(x: (W - maxWidth) / 2, y: H - top - fit.height, width: maxWidth, height: ceil(fit.height))
    CTFrameDraw(CTFramesetterCreateFrame(setter, CFRange(), CGPath(rect: rect, transform: nil), nil), ctx)
    return fit.height
}

let titleTop = 190 * k
let th = text(title, size: 112 * k, weight: 0.4, gray: 0.97, top: titleTop, maxWidth: W - 160 * k)
text(subtitle, size: 50 * k, weight: 0.0, gray: 0.62, top: titleTop + th + 28 * k, maxWidth: W - 200 * k)

// The capture, scaled to 82% width, with display-like rounded corners, running off the bottom edge.
let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: inPath) as CFURL, nil)!
let full = CGImageSourceCreateImageAtIndex(src, 0, nil)!
let shot = keep < 1 ? full.cropping(to: CGRect(x: 0, y: 0, width: full.width, height: Int(CGFloat(full.height) * keep)))! : full
let sw = W * 0.82
let sh = sw * CGFloat(shot.height) / CGFloat(shot.width)
let shotTop = titleTop + th + 230 * k
let frame = CGRect(x: (W - sw) / 2, y: H - shotTop - sh, width: sw, height: sh)
let radius = 150 * k * 0.82
// A cropped capture keeps rounded corners on top only; its bottom fades out below.
let clipFrame = keep < 1 ? CGRect(x: frame.minX, y: frame.minY - radius, width: frame.width, height: frame.height + radius) : frame
// Thin bezel so the screen separates from the background.
let bezel = clipFrame.insetBy(dx: -14 * k, dy: -14 * k)
ctx.addPath(CGPath(roundedRect: bezel, cornerWidth: radius + 14 * k, cornerHeight: radius + 14 * k, transform: nil))
ctx.setFillColor(CGColor(gray: 0.17, alpha: 1))
ctx.fillPath()
ctx.saveGState()
ctx.addPath(CGPath(roundedRect: clipFrame, cornerWidth: radius, cornerHeight: radius, transform: nil))
ctx.clip()
ctx.setFillColor(CGColor(gray: 0, alpha: 1))
ctx.fill(clipFrame)
ctx.interpolationQuality = .high
ctx.draw(shot, in: frame)
ctx.restoreGState()
if keep < 1 {
    // Fade the cut edge (and the bezel under it) into the background.
    let fadeTop = frame.minY + 420 * k
    let fade = CGGradient(colorsSpace: cs, colors: [CGColor(red: 0.045, green: 0.045, blue: 0.05, alpha: 0),
                                                     CGColor(red: 0.045, green: 0.045, blue: 0.05, alpha: 1)] as CFArray, locations: [0, 1])!
    ctx.saveGState()
    ctx.clip(to: CGRect(x: 0, y: 0, width: W, height: fadeTop))
    ctx.drawLinearGradient(fade, start: CGPoint(x: 0, y: fadeTop), end: CGPoint(x: 0, y: frame.minY), options: [.drawsAfterEndLocation])
    ctx.restoreGState()
}

let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: outPath) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
CGImageDestinationFinalize(dest)
