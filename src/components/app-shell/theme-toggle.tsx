"use client";

import {
  Monitor01Icon as Monitor,
  Moon01Icon as Moon,
  SunIcon as Sun,
} from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme } from "@/components/providers/theme-provider";
import { themeModes, type Theme } from "@/lib/theme/theme";

const themeIcons = {
  light: Sun,
  dark: Moon,
  system: Monitor,
} satisfies Record<Theme, typeof Sun>;

export function ThemeToggle() {
  const t = useTranslations("preferences");
  const { theme, setTheme } = useTheme();
  const Icon = themeIcons[theme];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("theme")}>
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => setTheme(value as Theme)}
        >
          {themeModes.map((option) => {
            const OptionIcon = themeIcons[option];

            return (
              <DropdownMenuRadioItem key={option} value={option}>
                <OptionIcon />
                <span className="flex-1">{t(option)}</span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
