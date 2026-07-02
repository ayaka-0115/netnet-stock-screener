export function Footer() {
  return (
    <footer className="mt-auto border-t border-gray-200 bg-gray-50 py-4 px-4 text-center text-xs text-gray-500">
      <p>
        本アプリはデータ表示ツールです。投資判断は自己責任で行ってください。
        掲載データはEDINET・J-Quantsから取得していますが、正確性・完全性を保証するものではありません。
      </p>
      <p className="mt-1">
        © {new Date().getFullYear()} netnet-screener
      </p>
    </footer>
  )
}
