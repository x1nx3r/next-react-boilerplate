"use client"
import * as React from "react"
import Link from "next/link"
import type { Route } from "next"
import { useTranslations } from "next-intl"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { ChevronLeftIcon, ChevronRightIcon } from "@x1nx3r/altics-react-icons";

function Pagination({
  className,
  "aria-label": ariaLabel,
  ...props
}: React.ComponentProps<"nav">) {
  const t = useTranslations("common")
  return (
    <nav
      role="navigation"
      aria-label={ariaLabel ?? t("pagination")}
      data-slot="pagination"
      className={cn("mx-auto flex w-full justify-center", className)}
      {...props}
    />
  )
}
function PaginationContent({
  className,
  ...props
}: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn("flex items-center gap-0.5", className)}
      {...props}
    />
  )
}
function PaginationItem({ ...props }: React.ComponentProps<"li">) {
  return <li data-slot="pagination-item" {...props} />
}
type PaginationLinkProps = {
  isActive?: boolean
  href?: string
  disabled?: boolean
} & Pick<React.ComponentProps<typeof Button>, "size" | "variant"> &
  Omit<React.ComponentProps<"a">, "href" | "className">
function PaginationLink({
  className,
  isActive,
  size = "icon",
  variant,
  href,
  disabled,
  children,
  ...props
}: PaginationLinkProps & { className?: string }) {
  const resolvedVariant = variant ?? (isActive ? "outline" : "ghost")
  if (!href || disabled) {
    return (
      <Button
        variant={resolvedVariant}
        size={size}
        className={cn(className)}
        disabled
        aria-label={props["aria-label"]}
        data-slot="pagination-link"
        data-active={isActive}
      >
        {children}
      </Button>
    )
  }
  return (
    <Button
      asChild
      variant={resolvedVariant}
      size={size}
      className={cn(className)}
    >
      <Link
        href={href as Route}
        aria-current={isActive ? "page" : undefined}
        data-slot="pagination-link"
        data-active={isActive}
        {...props}
      >
        {children}
      </Link>
    </Button>
  )
}
function PaginationPrevious({
  className,
  text,
  size = "default",
  ...props
}: PaginationLinkProps & { text?: string; className?: string }) {
  const t = useTranslations("common")
  const label = text ?? t("previous")
  return (
    <PaginationLink
      aria-label={label}
      size={size}
      className={cn("pl-1.5!", className)}
      {...props}
    >
      <ChevronLeftIcon data-icon="inline-start" />
      <span className="hidden sm:block">{label}</span>
    </PaginationLink>
  )
}
function PaginationNext({
  className,
  text,
  size = "default",
  ...props
}: PaginationLinkProps & { text?: string; className?: string }) {
  const t = useTranslations("common")
  const label = text ?? t("next")
  return (
    <PaginationLink
      aria-label={label}
      size={size}
      className={cn("pr-1.5!", className)}
      {...props}
    >
      <span className="hidden sm:block">{label}</span>
      <ChevronRightIcon data-icon="inline-end" />
    </PaginationLink>
  )
}
export {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
}
