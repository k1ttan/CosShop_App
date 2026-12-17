/**
 * Tiện ích nén ảnh phía Client (Client-side Image Compression)
 * Tự động chuyển đổi sang chuẩn WebP, giới hạn cạnh dài 1920px, chất lượng 82%.
 * Dùng URL.createObjectURL thay cho FileReader.readAsDataURL để tránh cấp phát chuỗi Base64 lớn trên luồng chính.
 */

export interface CompressionOptions {
  maxDimension?: number // Mặc định 1920px
  quality?: number      // Mặc định 0.82
}

/**
 * Nén file hình ảnh thành WebP Blob
 */
export async function compressImageToWebP(
  file: File,
  options: CompressionOptions = {}
): Promise<Blob> {
  const { maxDimension = 1920, quality = 0.82 } = options

  if (!file.type.startsWith('image/')) {
    return file
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Lỗi tải hình ảnh vào bộ nhớ'))
    }

    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      try {
        let { width, height } = img

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width)
            width = maxDimension
          } else {
            width = Math.round((width * maxDimension) / height)
            height = maxDimension
          }
        }

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height

        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(file)
          return
        }

        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, width, height)

        canvas.toBlob(
          (blob) => {
            resolve(blob || file)
          },
          'image/webp',
          quality
        )
      } catch (err) {
        reject(err)
      }
    }

    img.src = objectUrl
  })
}

/**
 * Định dạng dung lượng tệp thân thiện cho người dùng (Bytes -> KB / MB)
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}
