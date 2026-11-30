// App Store creative assets: product page header, search results, and the universal version.
// Usage: swift Marketing/banner.swift <out.png> <width> <height> <safeX> <safeY> <safeW> <safeH>
// The safe area is Apple's "art safe area" (from the top-left corner); key art stays inside it.
import CoreGraphics
import CoreText
import Foundation
import ImageIO
import UniformTypeIdentifiers

let a = CommandLine.arguments
let out = a[1]
let W = CGFloat(Double(a[2])!), H = CGFloat(Double(a[3])!)
// Convert the top-left safe area to Core Graphics' bottom-left coordinates.
let safe = CGRect(x: CGFloat(Double(a[4])!), y: H - CGFloat(Double(a[5])!) - CGFloat(Double(a[7])!),
                  width: CGFloat(Double(a[6])!), height: CGFloat(Double(a[7])!))

let cs = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CGContext(data: nil, width: Int(W), height: Int(H), bitsPerComponent: 8, bytesPerRow: 0, space: cs,
                    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!

// Matte black, like the icon.
let bg = CGGradient(colorsSpace: cs, colors: [CGColor(red: 0.105, green: 0.105, blue: 0.11, alpha: 1),
                                               CGColor(red: 0.04, green: 0.04, blue: 0.045, alpha: 1)] as CFArray, locations: [0, 1])!
ctx.drawLinearGradient(bg, start: CGPoint(x: 0, y: H), end: CGPoint(x: 0, y: 0), options: [])

// Background art: columns of faint post cards, the kind of feed that never ends.
let unit = safe.height / 6
let cardW = unit * 2.4, cardH = unit * 3, gap = unit * 0.45
ctx.setFillColor(CGColor(gray: 1, alpha: 0.045))
var col = 0
var x = -cardW * 0.3
while x < W {
    var y = -cardH + CGFloat(col % 3) * cardH * 0.37
    while y < H {
        let card = CGRect(x: x, y: y, width: cardW, height: cardH)
        ctx.addPath(CGPath(roundedRect: card, cornerWidth: unit * 0.28, cornerHeight: unit * 0.28, transform: nil))
        ctx.fillPath()
        y += cardH + gap
    }
    x += cardW + gap
    col += 1
}
// Fade the cards out toward the key art so it reads cleanly.
let center = CGPoint(x: safe.midX, y: safe.midY)
let vignette = CGGradient(colorsSpace: cs, colors: [CGColor(red: 0.07, green: 0.07, blue: 0.075, alpha: 1),
                                                     CGColor(red: 0.07, green: 0.07, blue: 0.075, alpha: 0.9),
                                                     CGColor(red: 0.07, green: 0.07, blue: 0.075, alpha: 0)] as CFArray,
                          locations: [0, 0.45, 1])!
ctx.drawRadialGradient(vignette, startCenter: center, startRadius: 0, endCenter: center,
                       endRadius: max(safe.width, safe.height) * 0.95, options: [.drawsAfterEndLocation])

// Grain.
var rng = SystemRandomNumberGenerator()
for _ in 0..<Int(W * H / 45) {
    ctx.setFillColor(CGColor(gray: Bool.random(using: &rng) ? 1 : 0, alpha: 0.03))
    ctx.fill(CGRect(x: CGFloat.random(in: 0..<W, using: &rng), y: CGFloat.random(in: 0..<H, using: &rng), width: 2, height: 2))
}

func font(_ size: CGFloat, _ weight: CGFloat) -> CTFont {
    let base = CTFontCreateUIFontForLanguage(.system, size, nil)!
    let desc = CTFontDescriptorCreateCopyWithAttributes(CTFontCopyFontDescriptor(base),
        [kCTFontTraitsAttribute: [kCTFontWeightTrait: weight]] as CFDictionary)
    return CTFontCreateWithFontDescriptor(desc, size, nil)
}
func line(_ s: String, _ f: CTFont, gray: CGFloat) -> CTLine {
    let attrs: [CFString: Any] = [kCTFontAttributeName: f, kCTForegroundColorAttributeName: CGColor(gray: gray, alpha: 1),
                                  kCTKernAttributeName: -CTFontGetSize(f) * 0.015]
    return CTLineCreateWithAttributedString(CFAttributedStringCreate(nil, s as CFString, attrs as CFDictionary)!)
}
func width(_ l: CTLine) -> CGFloat { CGFloat(CTLineGetTypographicBounds(l, nil, nil, nil)) }

// Key art: the icon's mark beside a two-line phrase, fitted inside the safe area.
let markH = safe.height * 0.78
let pillW = markH * 0.36, pillH = markH * 0.78, barH = markH * 0.115, barW = markH * 0.95
let markW = barW
var textSize = safe.height * 0.25
var l1 = line("Just your people.", font(textSize, 0.4), gray: 0.97)
var l2 = line("Then stop.", font(textSize, 0.4), gray: 0.55)
let spacing = safe.height * 0.12
// Shrink the text until mark + text fit the safe area's width.
while markW + spacing + max(width(l1), width(l2)) > safe.width * 0.98 && textSize > 10 {
    textSize *= 0.96
    l1 = line("Just your people.", font(textSize, 0.4), gray: 0.97)
    l2 = line("Then stop.", font(textSize, 0.4), gray: 0.55)
}
let groupW = markW + spacing + max(width(l1), width(l2))
let left = safe.midX - groupW / 2

let ink = CGColor(red: 0.95, green: 0.95, blue: 0.94, alpha: 1)
ctx.setFillColor(ink)
let markBottom = safe.midY - markH / 2
let bar = CGRect(x: left, y: markBottom, width: barW, height: barH)
ctx.addPath(CGPath(roundedRect: bar, cornerWidth: barH / 2, cornerHeight: barH / 2, transform: nil))
ctx.fillPath()
let pill = CGRect(x: left + (barW - pillW) / 2, y: markBottom + markH - pillH, width: pillW, height: pillH)
ctx.addPath(CGPath(roundedRect: pill, cornerWidth: pillW / 2, cornerHeight: pillW / 2, transform: nil))
ctx.fillPath()

let textX = left + markW + spacing
let lineGap = textSize * 1.12
ctx.textPosition = CGPoint(x: textX, y: safe.midY + lineGap * 0.5 - textSize * 0.36)
CTLineDraw(l1, ctx)
ctx.textPosition = CGPoint(x: textX, y: safe.midY - lineGap * 0.5 - textSize * 0.36)
CTLineDraw(l2, ctx)

let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: out) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
CGImageDestinationFinalize(dest)
