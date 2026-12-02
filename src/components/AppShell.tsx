"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Brain,
  FolderKanban,
  Layers,
  LayoutDashboard,
  Moon,
  Sun,
} from "lucide-react";
import styles from "./AppShell.module.css";

const NAV_ITEMS = [
  { href: "/", label: "Mural & Aulas", shortLabel: "Aulas", icon: LayoutDashboard },
  { href: "/modulos", label: "Módulos ABL", shortLabel: "Módulos", icon: Layers },
  { href: "/revisao", label: "Revisão Semanal", shortLabel: "Revisão", icon: Brain },
  { href: "/canva", label: "Projetos Canva", shortLabel: "Canva", icon: FolderKanban },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const saved = window.localStorage.getItem("micaella-theme");
    if (saved === "dark" || saved === "light") {
      setTheme(saved);
      document.documentElement.setAttribute("data-theme", saved);
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    window.localStorage.setItem("micaella-theme", next);
  };

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar} aria-label="Navegação principal">
        <Link href="/" className={styles.brandHeader}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="Emblema Micaella ABL"
            className={styles.brandIcon}
          />
          <div>
            <div className={styles.brandTitle}>Micaella</div>
            <div className={styles.brandSubtitle}>Medicina UVV · ABL</div>
          </div>
        </Link>

        <nav className={styles.navList}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navItem} ${active ? styles.navItemActive : ""}`}
              >
                <Icon size={19} strokeWidth={active ? 2.2 : 1.85} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.semesterCard}>
            <div className={styles.semesterTag}>7º Período · UVV</div>
            <div className={styles.semesterName}>Transição PBL → ABL</div>
            <div className={styles.semesterDesc}>
              Casos clínicos integrados, tutorias e revisão ativa semanal
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className={styles.themeToggle}
            aria-label="Alternar tema claro ou escuro"
          >
            <span>{theme === "light" ? "Modo Escuro" : "Modo Claro"}</span>
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </div>
      </aside>

      <div>
        <header className={styles.mobileHeader}>
          <Link href="/" className={styles.mobileBrand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="Micaella ABL" />
            <div>
              <div className={styles.brandTitle} style={{ fontSize: "1.02rem" }}>
                Micaella
              </div>
              <div className={styles.brandSubtitle}>7º Período · ABL</div>
            </div>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            className="btn btn-ghost btn-icon"
            aria-label="Alternar tema"
          >
            {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </header>

        <main className={styles.main}>{children}</main>
      </div>

      <nav className={styles.mobileNav} aria-label="Navegação mobile">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.mobileNavLink} ${active ? styles.mobileNavLinkActive : ""}`}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
