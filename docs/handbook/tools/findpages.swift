import PDFKit
let a = CommandLine.arguments
let doc = PDFDocument(url: URL(fileURLWithPath: a[1]))!
var out: [String] = []
for pair in a.dropFirst(2) {
  let parts = pair.split(separator: "=", maxSplits: 1).map(String.init)
  var page = 0
  for sel in doc.findString(parts[1], withOptions: [.caseInsensitive]) {
    if let p = sel.pages.first { let i = doc.index(for: p) + 1; if i >= 4 { page = i; break } }
  }
  out.append("\"\(parts[0])\": \(page)")
}
print("{" + out.joined(separator: ", ") + "}")
