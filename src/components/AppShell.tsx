import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  CreditCard,
  FileScan,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBusinessData } from '../context/BusinessDataContext';
import { useI18n } from '../context/I18nContext';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import { formatINR } from '../lib/formatters';
import { markAllNotificationsRead, markNotificationRead } from '../services/firestoreService';
import type { NavSection } from '../types';
import { AiChatPanel } from './AiChatPanel';
import { BusinessOnboarding } from './BusinessOnboarding';
import { Logo } from './Logo';

interface NavItem {
  id: NavSection;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'transactions', icon: ArrowLeftRight },
  { id: 'invoices', icon: FileScan },
  { id: 'khata', icon: BookOpen },
  { id: 'inventory', icon: Package },
  { id: 'forecast', icon: TrendingUp },
  { id: 'assistant', icon: Bot },
  { id: 'reports', icon: BarChart3 },
  { id: 'subscription', icon: CreditCard },
  { id: 'settings', icon: Settings },
];

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeSection,
  onNavigate,
  children,
}) => {
  const {
    firebaseUser,
    userProfile,
    businesses,
    selectedBusiness,
    setSelectedBusinessId,
    logout,
  } = useAuth();
  const { transactions, customers, products, notifications } = useBusinessData();
  const { language, setLanguage, dict, formatMsg, getNavLabel } = useI18n();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bizMenuOpen, setBizMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [showNewBizModal, setShowNewBizModal] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const unreadCount = notifications.filter((n) => !n.read).length;

  const activeLanguageOption =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ label: string; meta: string; section: NavSection }> = [];

    transactions
      .filter((t) => t.description.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((t) => {
        results.push({
          label: t.description || t.category,
          meta: `${t.type === 'income' ? '+' : '-'}${formatINR(t.amount)} · ${t.date}`,
          section: 'transactions',
        });
      });

    customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .slice(0, 3)
      .forEach((c) => {
        results.push({
          label: c.name,
          meta: `${dict.shell.khataDueMeta}: ${formatINR(c.outstandingBalance)}`,
          section: 'khata',
        });
      });

    products
      .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((p) => {
        results.push({
          label: p.name,
          meta: `SKU ${p.sku} · ${p.stockQuantity} ${p.unit}`,
          section: 'inventory',
        });
      });

    return results;
  }, [globalSearch, transactions, customers, products, dict.shell.khataDueMeta]);

  const activeNavLabel = getNavLabel(activeSection);

  const handleMarkAllRead = async () => {
    if (!selectedBusiness) return;
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length > 0) {
      await markAllNotificationsRead(selectedBusiness.id, unreadIds);
    }
  };

  const tierTitle = userProfile?.subscriptionTier
    ? `${userProfile.subscriptionTier.charAt(0).toUpperCase()}${userProfile.subscriptionTier.slice(1)}`
    : 'Free';

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#101B2B] text-slate-200 flex flex-col border-r border-slate-800/80 transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarCollapsed ? 'lg:w-[74px]' : 'w-[252px]'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80 shrink-0">
          <Logo variant="light" compact={sidebarCollapsed} />
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const label = getNavLabel(item.id);
            return (
              <button
                key={item.id}
                type="button"
                title={sidebarCollapsed ? label : undefined}
                onClick={() => {
                  onNavigate(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#10B981] text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                } ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{label}</span>}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400">
            <div className="font-medium text-slate-200 truncate">
              {formatMsg(dict.shell.planLabel, { tier: tierTitle })}
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigate('subscription');
                setMobileMenuOpen(false);
              }}
              className="mt-1 text-[#10B981] hover:underline cursor-pointer"
            >
              {dict.shell.manageSubscription}
            </button>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="hidden sm:inline text-sm font-semibold text-[#101B2B] whitespace-nowrap">
              {activeNavLabel}
            </span>

            {/* Business Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setBizMenuOpen((v) => !v);
                  setLangMenuOpen(false);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-medium text-[#101B2B] transition-colors cursor-pointer max-w-[180px] sm:max-w-[260px]"
              >
                <span className="truncate">
                  {selectedBusiness?.name ?? dict.shell.selectBusiness}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>

              {bizMenuOpen && (
                <div className="absolute left-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-lg py-2 z-50">
                  <div className="px-3 py-1.5 text-[11px] font-medium text-slate-400">
                    {dict.shell.yourWorkspaces}
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    {businesses.map((biz) => (
                      <button
                        key={biz.id}
                        type="button"
                        onClick={() => {
                          setSelectedBusinessId(biz.id);
                          setBizMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer ${
                          biz.id === selectedBusiness?.id
                            ? 'bg-emerald-50/70 text-[#101B2B] font-medium'
                            : 'text-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{biz.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {biz.category}{' '}
                            {biz.isDemo
                              ? `· ${dict.shell.demoWorkspaceTag}`
                              : `· ${dict.shell.liveBooksTag}`}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="mt-1 pt-1 border-t border-slate-100 px-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBizMenuOpen(false);
                        setShowNewBizModal(true);
                      }}
                      className="w-full inline-flex items-center gap-2 px-2 py-2 rounded-lg text-xs font-medium text-[#10B981] hover:bg-emerald-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {dict.shell.addBusinessOrDemo}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Search + Language + Ask AI + Notifications + User Profile */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Global Search */}
            <div className="relative hidden xl:block w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={dict.shell.searchPlaceholder}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#10B981]"
              />
              {searchResults.length > 0 && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg py-2 z-50">
                  {searchResults.map((res, idx) => (
                    <button
                      key={`${res.section}-${idx}`}
                      type="button"
                      onClick={() => {
                        onNavigate(res.section);
                        setGlobalSearch('');
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="text-xs font-medium text-[#101B2B] truncate">{res.label}</div>
                      <div className="text-[11px] text-slate-500 truncate">{res.meta}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Language Switcher */}
            <div className="relative">
              <button
                type="button"
                aria-label={dict.shell.chooseLanguage}
                title={dict.shell.chooseLanguage}
                onClick={() => {
                  setLangMenuOpen((v) => !v);
                  setBizMenuOpen(false);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-[#101B2B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Languages className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>{activeLanguageOption.shortLabel}</span>
                <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
              </button>

              {langMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50">
                  <div className="px-3.5 py-1.5 text-[11px] font-medium text-slate-400 border-b border-slate-100">
                    {dict.shell.chooseLanguage}
                  </div>
                  {SUPPORTED_LANGUAGES.map((opt) => {
                    const selected = opt.code === language;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => {
                          setLanguage(opt.code);
                          setLangMenuOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer ${
                          selected ? 'bg-emerald-50/70 text-[#101B2B] font-semibold' : 'text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="truncate">{opt.nativeLabel}</span>
                          {opt.code !== 'en' && (
                            <span className="text-[11px] text-slate-400 font-normal">
                              · {opt.englishLabel}
                            </span>
                          )}
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick Ask AI Chatbot Trigger */}
            {activeSection !== 'assistant' && (
              <button
                type="button"
                onClick={() => {
                  setChatDrawerOpen(true);
                  setBizMenuOpen(false);
                  setLangMenuOpen(false);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#101B2B] text-white hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Bot className="w-3.5 h-3.5 text-[#10B981]" />
                <span className="hidden sm:inline">{dict.shell.askAi}</span>
              </button>
            )}

            {/* Notification Center */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setBizMenuOpen(false);
                  setLangMenuOpen(false);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-[#10B981] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#101B2B]">
                      {formatMsg(dict.shell.notificationsTitle, { count: unreadCount })}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs text-[#10B981] hover:underline cursor-pointer"
                      >
                        {dict.shell.markAllRead}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        {dict.shell.noAlerts}
                      </div>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.read && selectedBusiness) {
                              await markNotificationRead(selectedBusiness.id, n.id);
                            }
                            if (n.type === 'low_stock') onNavigate('inventory');
                            else if (n.type === 'khata_reminder') onNavigate('khata');
                            else if (n.type === 'forecast') onNavigate('forecast');
                            else if (n.type === 'budget_alert') onNavigate('dashboard');
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                            n.read ? 'opacity-70' : 'bg-emerald-50/30'
                          }`}
                        >
                          <div className="text-xs font-semibold text-[#101B2B]">{n.title}</div>
                          <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                            {n.message}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setBizMenuOpen(false);
                  setLangMenuOpen(false);
                  setNotifOpen(false);
                }}
                className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="w-6 h-6 rounded-md bg-[#101B2B] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {(userProfile?.displayName || firebaseUser?.email || 'U').charAt(0).toUpperCase()}
                </div>
                <span className="hidden sm:inline text-xs font-medium text-[#101B2B] max-w-[120px] truncate">
                  {userProfile?.displayName || firebaseUser?.displayName || 'Account'}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-2 z-50">
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <div className="text-xs font-semibold text-[#101B2B] truncate">
                      {userProfile?.displayName || 'Business Owner'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {firebaseUser?.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('settings');
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {dict.shell.userAndBizProfile}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('subscription');
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {dict.shell.subscriptionPlan}
                  </button>
                  <div className="mt-1 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => logout()}
                      className="w-full text-left px-3.5 py-2 text-xs text-red-600 hover:bg-red-50 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      {dict.shell.signOut}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Clear Demo Banner when viewing Demo Workspace */}
        {selectedBusiness?.isDemo && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span>
              {dict.shell.demoBannerPrefix}{' '}
              <span className="font-semibold">{dict.shell.demoBannerWorkspace}</span>{' '}
              {dict.shell.demoBannerSuffix}
            </span>
            <button
              type="button"
              onClick={() => setShowNewBizModal(true)}
              className="font-semibold text-[#101B2B] hover:underline cursor-pointer"
            >
              {dict.shell.demoBannerAction}
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {showNewBizModal && (
        <BusinessOnboarding isModal onCancel={() => setShowNewBizModal(false)} />
      )}

      {/* Global Quick AI Chatbot Slide-Over Drawer */}
      {chatDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setChatDrawerOpen(false)}
          />
          <div className="relative z-10 w-full max-w-lg bg-[#F5F7FA] h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#101B2B] text-[#10B981] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-[#101B2B] truncate">
                    {dict.shell.aiAssistantTitle}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {selectedBusiness?.name || 'Business Assistant'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setChatDrawerOpen(false);
                    onNavigate('assistant');
                  }}
                  className="text-xs font-medium text-[#10B981] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {dict.shell.fullView}
                </button>
                <button
                  type="button"
                  onClick={() => setChatDrawerOpen(false)}
                  aria-label="Close AI Assistant drawer"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#101B2B] hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 p-4 flex flex-col">
              <AiChatPanel compact />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
