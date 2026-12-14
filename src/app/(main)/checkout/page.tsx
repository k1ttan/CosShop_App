import React, { Suspense } from 'react'
import { Metadata } from 'next'
import { NavbarWithCart } from '@/components/layout/NavbarWithCart'
import { CheckoutClient } from '@/components/checkout/CheckoutClient'

export const metadata: Metadata = {
  title: 'Đặt Thuê & Thanh Toán | CosRent Cosplay',
  description: 'Xác nhận khoảng ngày thuê trên Schedule View, điền thông tin nhận đồ và thanh toán đặt cọc bảo chứng.',
}

export default function CheckoutPage() {
  return (
    <div className="min-h-screen bg-ground text-ink flex flex-col font-sans selection:bg-pink-500 selection:text-white">
      {/* Navigation */}
      <NavbarWithCart />

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 w-full flex-1 pt-4">
        <Suspense
          fallback={
            <div className="py-20 text-center text-xs font-bold text-ink-secondary animate-pulse">
              Đang tải thông tin đặt đồ...
            </div>
          }
        >
          <CheckoutClient />
        </Suspense>
      </main>

      <footer className="mt-12 py-6 px-4 text-center text-xs text-ink-secondary max-w-5xl mx-auto w-full">
        <span className="font-bold text-ink">CosRent</span> • Cho thuê trang phục cosplay
      </footer>
    </div>
  )
}
