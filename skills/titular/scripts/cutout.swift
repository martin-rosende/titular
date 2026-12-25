// Cuts the person out of a video with Apple's Vision framework. Runs on the Mac, downloads nothing.
// cutout in.mov width height   Writes RGBA frames to stdout.
// cutout faces < picture        Prints where the faces are, from 0 to 1, as JSON.
import AVFoundation
import CoreImage
import Foundation
import Vision

let a = CommandLine.arguments
func fail(_ s: String) -> Never { FileHandle.standardError.write("\(s)\n".data(using: .utf8)!); exit(1) }

if a.count == 2, a[1] == "faces" {
    let request = VNDetectFaceRectanglesRequest()
    do { try VNImageRequestHandler(data: FileHandle.standardInput.readDataToEndOfFile()).perform([request]) } catch { fail(error.localizedDescription) }
    // Vision counts from the bottom. A face box stops at the eyebrows, so the forehead is added.
    let boxes = (request.results ?? []).map { f -> String in let b = f.boundingBox; return "{\"l\":\(b.minX),\"r\":\(b.maxX),\"t\":\(max(0, 1 - b.maxY - b.height * 0.25)),\"b\":\(1 - b.minY)}" }
    print("[\(boxes.joined(separator: ","))]")
    exit(0)
}
guard a.count == 4, let w = Int(a[2]), let h = Int(a[3]) else { fail("cutout in.mov width height") }

func cut() async throws {
    let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
    guard let track = try await asset.loadTracks(withMediaType: .video).first else { fail("The video has no picture") }
    let reader = try AVAssetReader(asset: asset)
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h])
    output.alwaysCopiesSampleData = false
    reader.add(output)
    guard reader.startReading() else { fail("The video could not be read") }
    let ci = CIContext(options: [.workingColorSpace: NSNull(), .outputColorSpace: NSNull(), .cacheIntermediates: false])
    let person = VNGeneratePersonSegmentationRequest(), sequence = VNSequenceRequestHandler(), out = FileHandle.standardOutput
    person.qualityLevel = .accurate
    person.outputPixelFormat = kCVPixelFormatType_OneComponent8
    var pixels = [UInt8](repeating: 0, count: w * h * 4), mask = [UInt8](repeating: 0, count: w * h), frames = 0, seen = 0
    while let sample = output.copyNextSampleBuffer() {
        guard let px = CMSampleBufferGetImageBuffer(sample) else { continue }
        try autoreleasepool {
            let img = CIImage(cvPixelBuffer: px)
            try sequence.perform([person], on: px)
            ci.render(img, toBitmap: &pixels, rowBytes: w * 4, bounds: img.extent, format: .RGBA8, colorSpace: nil)
            if let m = person.results?.first?.pixelBuffer {
                let e = CIImage(cvPixelBuffer: m).extent, scaled = CIImage(cvPixelBuffer: m).clampedToExtent().transformed(by: CGAffineTransform(scaleX: img.extent.width / e.width, y: img.extent.height / e.height))
                ci.render(scaled, toBitmap: &mask, rowBytes: w, bounds: img.extent, format: .R8, colorSpace: nil)
            } else { for i in mask.indices { mask[i] = 0 } }
            // The mask only sets alpha. The colour stays whole, so the edge gets no dark halo.
            for i in mask.indices { pixels[i * 4 + 3] = mask[i]; if mask[i] > 128 { seen += 1 } }
        }
        try out.write(contentsOf: Data(pixels))
        frames += 1
    }
    if reader.status == .failed { fail("Reading stopped: \(reader.error?.localizedDescription ?? "")") }
    if frames == 0 || Double(seen) / Double(frames) / Double(w * h) < 0.004 { fail("No person found in this part of the video. Remove --behind") }
}

let done = DispatchSemaphore(value: 0)
Task { do { try await cut() } catch { fail(error.localizedDescription) }; done.signal() }
done.wait()
