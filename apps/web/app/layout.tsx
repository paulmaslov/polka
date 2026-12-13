import "@fontsource-variable/manrope/index.css";
import "./styles.css";
export const metadata = {
  title: "Полка — домашняя библиотека",
  description: "Каталог книг, список чтения и места хранения.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
