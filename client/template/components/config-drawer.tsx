'use client';

import { type SVGProps } from 'react';
import { Root as Radio, Item } from '@radix-ui/react-radio-group';
import { CircleCheck, RotateCcw, Settings } from 'lucide-react';

import { useI18n } from '@/template/i18n/provider';
import { IconDir } from '@/template/assets/custom/icon-dir';
import { IconLayoutCompact } from '@/components/shared/appearance/icon-layout-compact';
import { IconLayoutDefault } from '@/components/shared/appearance/icon-layout-default';
import { IconLayoutFull } from '@/components/shared/appearance/icon-layout-full';
import { IconSidebarFloating } from '@/components/shared/appearance/icon-sidebar-floating';
import { IconSidebarInset } from '@/components/shared/appearance/icon-sidebar-inset';
import { IconSidebarSidebar } from '@/components/shared/appearance/icon-sidebar-sidebar';
import { IconThemeDark } from '@/components/shared/appearance/icon-theme-dark';
import { IconThemeLight } from '@/components/shared/appearance/icon-theme-light';
import { IconThemeSystem } from '@/components/shared/appearance/icon-theme-system';
import { cn } from '@/lib/utils';
import { useDirection } from '@/template/context/direction-provider';
import { type Collapsible, useLayout } from '@/template/context/layout-provider';
import { useTheme } from '@/template/context/theme-provider';
import { Button } from '@/template/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/template/components/ui/sheet';

import { useSidebar } from './ui/sidebar';

export function ConfigDrawer() {
  const { t } = useI18n();
  const { setOpen } = useSidebar();
  const { resetDir } = useDirection();
  const { resetTheme } = useTheme();
  const { resetLayout } = useLayout();

  const handleReset = () => {
    setOpen(true);
    resetDir();
    resetTheme();
    resetLayout();
  };

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('Open theme settings')}
          className="rounded-full"
        >
          <Settings aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent className="flex flex-col">
        <SheetHeader className="pb-0 text-start">
          <SheetTitle>{t('Theme Settings')}</SheetTitle>
          <SheetDescription>
            {t('Adjust the appearance and layout to suit your preferences.')}{' '}
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-6 overflow-y-auto px-4">
          <ThemeConfig />
          <SidebarConfig />
          <LayoutConfig />
          <DirConfig />
        </div>
        <SheetFooter className="gap-2">
          <Button
            variant="destructive"
            onClick={handleReset}
            aria-label={t('Reset all settings to default values')}
          >
            {t('Reset')}{' '}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function SectionTitle({
  title,
  showReset = false,
  onReset,
  resetAriaLabel,
  className,
}: {
  title: string;
  showReset?: boolean;
  onReset?: () => void;
  /** Shown on the small per-section reset (RotateCcw) for accessibility and tests. */
  resetAriaLabel?: string;
  className?: string;
}) {
  const { t } = useI18n();

  return (
    <div
      className={cn(
        'mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground',
        className,
      )}
    >
      {t(title)}
      {showReset && onReset && (
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="size-4 rounded-full"
          onClick={onReset}
          aria-label={resetAriaLabel ? t(resetAriaLabel) : undefined}
        >
          <RotateCcw className="size-3" />
        </Button>
      )}
    </div>
  );
}

function RadioGroupItem({
  item,
  isTheme = false,
}: {
  item: {
    value: string;
    label: string;
    icon: (props: SVGProps<SVGSVGElement>) => React.ReactElement;
  };
  isTheme?: boolean;
}) {
  const { t } = useI18n();

  return (
    <Item
      value={item.value}
      className={cn('group outline-none', 'transition duration-200 ease-in')}
      aria-label={t('Select {label}', { label: t(item.label) })}
      aria-describedby={`${item.value}-description`}
    >
      <div
        className={cn(
          'relative rounded-[6px] ring-[1px] ring-border',
          'group-data-[state=checked]:shadow-2xl group-data-[state=checked]:ring-primary',
          'group-focus-visible:ring-2',
        )}
        role="img"
        aria-hidden="false"
        aria-label={t('{label} option preview', { label: t(item.label) })}
      >
        <CircleCheck
          className={cn(
            'size-6 fill-primary stroke-white',
            'group-data-[state=unchecked]:hidden',
            'absolute top-0 right-0 translate-x-1/2 -translate-y-1/2',
          )}
          aria-hidden="true"
        />
        <item.icon
          className={cn(
            !isTheme &&
              'fill-primary stroke-primary group-data-[state=unchecked]:fill-muted-foreground group-data-[state=unchecked]:stroke-muted-foreground',
          )}
          aria-hidden="true"
        />
      </div>
      <div className="mt-1 text-xs" id={`${item.value}-description`} aria-live="polite">
        {t(item.label)}
      </div>
    </Item>
  );
}

function ThemeConfig() {
  const { t } = useI18n();
  const { defaultTheme, theme, setTheme } = useTheme();

  return (
    <div>
      <SectionTitle
        title={t('Theme')}
        showReset={theme !== defaultTheme}
        onReset={() => setTheme(defaultTheme)}
        resetAriaLabel="Reset theme preference to default"
      />
      <Radio
        value={theme}
        onValueChange={setTheme}
        className="grid w-full max-w-md grid-cols-3 gap-4"
        aria-label={t('Select theme preference')}
        aria-describedby="theme-description"
      >
        {[
          {
            value: 'system',
            label: 'System',
            icon: IconThemeSystem,
          },
          {
            value: 'light',
            label: 'Light',
            icon: IconThemeLight,
          },
          {
            value: 'dark',
            label: 'Dark',
            icon: IconThemeDark,
          },
        ].map((item) => (
          <RadioGroupItem key={item.value} item={item} isTheme />
        ))}
      </Radio>
      <div id="theme-description" className="sr-only">
        {t('Choose between system preference, light mode, or dark mode')}{' '}
      </div>
    </div>
  );
}

function SidebarConfig() {
  const { t } = useI18n();
  const { defaultVariant, variant, setVariant } = useLayout();

  return (
    <div className="max-md:hidden">
      <SectionTitle
        title={t('Sidebar')}
        showReset={defaultVariant !== variant}
        onReset={() => setVariant(defaultVariant)}
        resetAriaLabel="Reset sidebar style to default"
      />
      <Radio
        value={variant}
        onValueChange={setVariant}
        className="grid w-full max-w-md grid-cols-3 gap-4"
        aria-label={t('Select sidebar style')}
        aria-describedby="sidebar-description"
      >
        {[
          {
            value: 'inset',
            label: 'Inset',
            icon: IconSidebarInset,
          },
          {
            value: 'floating',
            label: 'Floating',
            icon: IconSidebarFloating,
          },
          {
            value: 'sidebar',
            label: 'Sidebar',
            icon: IconSidebarSidebar,
          },
        ].map((item) => (
          <RadioGroupItem key={item.value} item={item} />
        ))}
      </Radio>
      <div id="sidebar-description" className="sr-only">
        {t('Choose between inset, floating, or standard sidebar layout')}{' '}
      </div>
    </div>
  );
}

function LayoutConfig() {
  const { t } = useI18n();
  const { open, setOpen } = useSidebar();
  const { defaultCollapsible, collapsible, setCollapsible } = useLayout();

  const radioState = open ? 'default' : collapsible;

  return (
    <div className="max-md:hidden">
      <SectionTitle
        title={t('Layout')}
        showReset={radioState !== 'default'}
        onReset={() => {
          setOpen(true);
          setCollapsible(defaultCollapsible);
        }}
        resetAriaLabel="Reset layout options to default"
      />
      <Radio
        value={radioState}
        onValueChange={(v) => {
          if (v === 'default') {
            setOpen(true);

            return;
          }

          setOpen(false);
          setCollapsible(v as Collapsible);
        }}
        className="grid w-full max-w-md grid-cols-3 gap-4"
        aria-label={t('Select layout style')}
        aria-describedby="layout-description"
      >
        {[
          {
            value: 'default',
            label: 'Default',
            icon: IconLayoutDefault,
          },
          {
            value: 'icon',
            label: 'Compact',
            icon: IconLayoutCompact,
          },
          {
            value: 'offcanvas',
            label: 'Full layout',
            icon: IconLayoutFull,
          },
        ].map((item) => (
          <RadioGroupItem key={item.value} item={item} />
        ))}
      </Radio>
      <div id="layout-description" className="sr-only">
        {t('Choose between default expanded, compact icon-only, or full layout mode')}{' '}
      </div>
    </div>
  );
}

function DirConfig() {
  const { t } = useI18n();
  const { defaultDir, dir, setDir } = useDirection();

  return (
    <div>
      <SectionTitle
        title={t('Direction')}
        showReset={defaultDir !== dir}
        onReset={() => setDir(defaultDir)}
        resetAriaLabel="Reset text direction to default"
      />
      <Radio
        value={dir}
        onValueChange={setDir}
        className="grid w-full max-w-md grid-cols-3 gap-4"
        aria-label={t('Select site direction')}
        aria-describedby="direction-description"
      >
        {[
          {
            value: 'ltr',
            label: 'Left to Right',
            icon: (props: SVGProps<SVGSVGElement>) => <IconDir dir="ltr" {...props} />,
          },
          {
            value: 'rtl',
            label: 'Right to Left',
            icon: (props: SVGProps<SVGSVGElement>) => <IconDir dir="rtl" {...props} />,
          },
        ].map((item) => (
          <RadioGroupItem key={item.value} item={item} />
        ))}
      </Radio>
      <div id="direction-description" className="sr-only">
        {t('Choose between left-to-right or right-to-left site direction')}{' '}
      </div>
    </div>
  );
}
