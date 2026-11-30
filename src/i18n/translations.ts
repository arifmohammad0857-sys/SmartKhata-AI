import type { NavSection, PaymentMethod, TransactionCategory } from '../types';

export type LanguageCode = 'en' | 'hi' | 'mr' | 'te' | 'ta';

export interface LanguageOption {
  code: LanguageCode;
  nativeLabel: string;
  englishLabel: string;
  shortLabel: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English', shortLabel: 'EN' },
  { code: 'hi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi', shortLabel: 'हिन्दी' },
  { code: 'mr', nativeLabel: 'मराठी', englishLabel: 'Marathi', shortLabel: 'मराठी' },
  { code: 'te', nativeLabel: 'తెలుగు', englishLabel: 'Telugu', shortLabel: 'తెలుగు' },
  { code: 'ta', nativeLabel: 'தமிழ்', englishLabel: 'Tamil', shortLabel: 'தமிழ்' },
];

export interface TranslationDictionary {
  nav: Record<NavSection, string>;
  shell: {
    manageSubscription: string;
    selectBusiness: string;
    yourWorkspaces: string;
    demoWorkspaceTag: string;
    liveBooksTag: string;
    addBusinessOrDemo: string;
    searchPlaceholder: string;
    khataDueMeta: string;
    askAi: string;
    notificationsTitle: string;
    markAllRead: string;
    noAlerts: string;
    userAndBizProfile: string;
    subscriptionPlan: string;
    signOut: string;
    demoBannerPrefix: string;
    demoBannerWorkspace: string;
    demoBannerSuffix: string;
    demoBannerAction: string;
    aiAssistantTitle: string;
    fullView: string;
    planLabel: string;
    languageLabel: string;
    chooseLanguage: string;
  };
  categories: Record<TransactionCategory, string>;
  paymentMethods: Record<PaymentMethod, string>;
  dashboard: {
    title: string;
    subtitle: string;
    presets: {
      today: string;
      '7d': string;
      month: string;
      all: string;
      custom: string;
    };
    dateTo: string;
    scanInvoice: string;
    recordEntry: string;
    quickBill: string;
    gallaTitle: string;
    gallaSubtitle: string;
    gallaCashDrawer: string;
    gallaCashBreakdown: string;
    gallaUpiCollected: string;
    gallaBankCard: string;
    gallaKhataToday: string;
    gallaKhataBreakdown: string;
    budgetExceededBannerTitle: string;
    budgetWarningBannerTitle: string;
    budgetExceededBannerMsg: string;
    budgetWarningBannerMsg: string;
    reviewExpenses: string;
    adjustBudget: string;
    totalRevenue: string;
    vsLastMonth: string;
    thisMonthLabel: string;
    totalExpenses: string;
    acrossExpenseEntries: string;
    netProfit: string;
    marginLabel: string;
    pendingCustomerCredit: string;
    transactionsAndDues: string;
    monthlyExpenseBudget: string;
    budgetSubtitle: string;
    statusExceeded: string;
    statusWarning: string;
    statusWithin: string;
    editBudget: string;
    setMonthlyBudget: string;
    currentMonthExpenses: string;
    noBudgetConfigured: string;
    configureAlertThreshold: string;
    spentThisMonth: string;
    monthlyLimit: string;
    overBudgetBy: string;
    remainingBudget: string;
    utilizationAndAlert: string;
    usedAlertAt: string;
    topSpend: string;
    cashflowTitle: string;
    cashflowSubtitle: string;
    viewMlForecast: string;
    noTxPeriodTitle: string;
    noTxPeriodDesc: string;
    addFirstTransaction: string;
    seriesRevenue: string;
    seriesExpenses: string;
    expenseBreakdownTitle: string;
    expenseBreakdownSubtitle: string;
    noExpensesPeriod: string;
    recentTransactionsTitle: string;
    viewAll: string;
    noMatchingTransactions: string;
    colDate: string;
    colDescription: string;
    colCategory: string;
    colMethod: string;
    colAmount: string;
    lowStockTitle: string;
    manageStock: string;
    allStockHealthy: string;
    addInventoryHint: string;
    noLowStockHint: string;
    skuPrefix: string;
    budgetModalTitle: string;
    budgetModalSubtitle: string;
    budgetLimitLabel: string;
    budgetThresholdLabel: string;
    budgetThresholdConfiguredHelp: string;
    budgetThresholdDefaultHelp: string;
    disableBudget: string;
    cancel: string;
    saveBudget: string;
    saving: string;
    invalidLimitError: string;
    invalidPctError: string;
  };
  settingsLanguage: {
    title: string;
    subtitle: string;
  };
}

export const TRANSLATIONS: Record<LanguageCode, TranslationDictionary> = {
  en: {
    nav: {
      dashboard: 'Dashboard',
      transactions: 'Transactions',
      invoices: 'AI Invoice Scanner',
      khata: 'Digital Khata',
      inventory: 'Inventory',
      forecast: 'Sales Forecast',
      assistant: 'AI Assistant',
      reports: 'Reports & Export',
      subscription: 'Subscription',
      settings: 'Settings & Audit',
    },
    shell: {
      manageSubscription: 'Manage subscription',
      selectBusiness: 'Select Business',
      yourWorkspaces: 'Your Business Workspaces',
      demoWorkspaceTag: 'Demo Workspace',
      liveBooksTag: 'Live Books',
      addBusinessOrDemo: 'Add Business or Launch Demo',
      searchPlaceholder: 'Search ledger, Khata, SKU...',
      khataDueMeta: 'Khata Due',
      askAi: 'Ask AI',
      notificationsTitle: 'Notifications ({count} unread)',
      markAllRead: 'Mark all read',
      noAlerts: 'No alerts yet for this business.',
      userAndBizProfile: 'User & Business Profile',
      subscriptionPlan: 'Subscription Plan',
      signOut: 'Sign Out',
      demoBannerPrefix: 'Viewing isolated',
      demoBannerWorkspace: 'Demo Workspace',
      demoBannerSuffix: 'with sample retail records.',
      demoBannerAction: 'Create your real business workspace',
      aiAssistantTitle: 'SmartKhata AI Assistant',
      fullView: 'Full view',
      planLabel: '{tier} Plan',
      languageLabel: 'Language',
      chooseLanguage: 'Choose Display Language',
    },
    categories: {
      sales: 'Sales Revenue',
      rent: 'Shop / Office Rent',
      salaries: 'Staff Salaries',
      inventory: 'Inventory Purchase',
      electricity: 'Electricity & Utilities',
      transportation: 'Transportation & Freight',
      other_income: 'Other Income',
      other_expense: 'Other Expenses',
    },
    paymentMethods: {
      cash: 'Cash',
      upi: 'UPI',
      bank_transfer: 'Bank Transfer',
      card: 'Card',
      credit: 'Credit (Khata)',
    },
    dashboard: {
      title: 'Financial Overview',
      subtitle: 'Live metrics calculated directly from your business records',
      presets: {
        today: 'Today',
        '7d': 'Last 7 Days',
        month: 'This Month',
        all: 'All Time',
        custom: 'Custom',
      },
      dateTo: 'to',
      scanInvoice: 'Scan Invoice',
      recordEntry: 'Record Entry',
      quickBill: 'Quick Bill',
      gallaTitle: "Today's Counter & Galla Reconciliation",
      gallaSubtitle: 'Live cash drawer, digital collections, and Khata udhar activity for today',
      gallaCashDrawer: 'Cash in Drawer (Net)',
      gallaCashBreakdown: 'In {inAmt} · Out {outAmt}',
      gallaUpiCollected: 'UPI Collected Today',
      gallaBankCard: 'Bank & Card Today',
      gallaKhataToday: 'Khata Given Today',
      gallaKhataBreakdown: 'Repaid today: {repaid}',
      budgetExceededBannerTitle: 'Monthly Expense Budget Exceeded ({month})',
      budgetWarningBannerTitle: 'Approaching Monthly Expense Budget ({month})',
      budgetExceededBannerMsg:
        'Current month expenses of {spent} have exceeded your {limit} limit by {diff} ({pct}% used).',
      budgetWarningBannerMsg:
        'You have used {pct}% ({spent}) of your {limit} monthly budget — {remaining} remaining.',
      reviewExpenses: 'Review Expenses',
      adjustBudget: 'Adjust Budget',
      totalRevenue: 'Total Revenue',
      vsLastMonth: '{pct} vs last month',
      thisMonthLabel: 'This month: {amount}',
      totalExpenses: 'Total Expenses',
      acrossExpenseEntries: 'Across {count} expense entries',
      netProfit: 'Net Profit',
      marginLabel: 'Margin: {pct}',
      pendingCustomerCredit: 'Pending Customer Credit',
      transactionsAndDues: '{txCount} transactions · {dueCount} active dues',
      monthlyExpenseBudget: 'Monthly Expense Budget',
      budgetSubtitle: 'Tracks actual calendar-month expenses against your spending threshold',
      statusExceeded: 'Budget Exceeded',
      statusWarning: 'Approaching Limit',
      statusWithin: 'Within Budget',
      editBudget: 'Edit Budget',
      setMonthlyBudget: 'Set Monthly Budget',
      currentMonthExpenses: 'Current month expenses: {amount} ·',
      noBudgetConfigured: 'No monthly spending threshold is configured yet.',
      configureAlertThreshold: 'Configure alert threshold',
      spentThisMonth: 'Spent This Month',
      monthlyLimit: 'Monthly Limit',
      overBudgetBy: 'Over Budget By',
      remainingBudget: 'Remaining Budget',
      utilizationAndAlert: 'Utilization & Alert',
      usedAlertAt: '{used}% used · Alert at {alert}%',
      topSpend: 'Top spend: {category} ({amount})',
      cashflowTitle: 'Revenue & Expense Cashflow',
      cashflowSubtitle: 'Daily inflow vs outflow for selected period',
      viewMlForecast: 'View ML Forecast',
      noTxPeriodTitle: 'No transactions in this period',
      noTxPeriodDesc: 'Add income or expense records to visualize cashflow trends.',
      addFirstTransaction: 'Add First Transaction',
      seriesRevenue: 'Revenue',
      seriesExpenses: 'Expenses',
      expenseBreakdownTitle: 'Expense Breakdown',
      expenseBreakdownSubtitle: 'Spending distribution by category',
      noExpensesPeriod: 'No expense entries recorded for this period.',
      recentTransactionsTitle: 'Recent Transactions',
      viewAll: 'View all',
      noMatchingTransactions: 'No transactions match this filter.',
      colDate: 'Date',
      colDescription: 'Description',
      colCategory: 'Category',
      colMethod: 'Method',
      colAmount: 'Amount',
      lowStockTitle: 'Low-Stock Alerts',
      manageStock: 'Manage stock',
      allStockHealthy: 'All stock levels healthy',
      addInventoryHint: 'Add inventory items to track reorder thresholds.',
      noLowStockHint: 'No SKUs are currently below their minimum threshold.',
      skuPrefix: 'SKU {sku} · Threshold {threshold} {unit}',
      budgetModalTitle: 'Configure Monthly Expense Budget',
      budgetModalSubtitle:
        'Receive instant dashboard & notification alerts when spending crosses your threshold',
      budgetLimitLabel: 'Monthly Expense Limit (INR)',
      budgetThresholdLabel: 'Early Warning Alert Threshold (%)',
      budgetThresholdConfiguredHelp:
        'Early warning triggers at {warnAmount}; exceeded alert triggers above {limitAmount}.',
      budgetThresholdDefaultHelp:
        'Set an early warning percentage (default 80%) before reaching 100% of your budget.',
      disableBudget: 'Disable Budget',
      cancel: 'Cancel',
      saveBudget: 'Save Budget',
      saving: 'Saving...',
      invalidLimitError: 'Enter a valid monthly budget amount between ₹1 and ₹10,00,00,000.',
      invalidPctError: 'Warning threshold percentage must be between 1% and 100%.',
    },
    settingsLanguage: {
      title: 'Display Language',
      subtitle: 'Switch the dashboard & navigation between English, Hindi, Marathi, Telugu, and Tamil',
    },
  },

  hi: {
    nav: {
      dashboard: 'डैशबोर्ड',
      transactions: 'लेन-देन',
      invoices: 'AI बिल स्कैनर',
      khata: 'डिजिटल खाता',
      inventory: 'इन्वेंटरी',
      forecast: 'बिक्री पूर्वानुमान',
      assistant: 'AI सहायक',
      reports: 'रिपोर्ट व एक्सपोर्ट',
      subscription: 'सब्सक्रिप्शन',
      settings: 'सेटिंग्स व ऑडिट',
    },
    shell: {
      manageSubscription: 'सब्सक्रिप्शन प्रबंधित करें',
      selectBusiness: 'व्यवसाय चुनें',
      yourWorkspaces: 'आपके व्यवसाय कार्यक्षेत्र',
      demoWorkspaceTag: 'डेमो कार्यक्षेत्र',
      liveBooksTag: 'लाइव खाते',
      addBusinessOrDemo: 'नया व्यवसाय जोड़ें या डेमो खोलें',
      searchPlaceholder: 'लेजर, खाता, SKU खोजें...',
      khataDueMeta: 'खाता बकाया',
      askAi: 'AI से पूछें',
      notificationsTitle: 'सूचनाएं ({count} अपठित)',
      markAllRead: 'सभी पठित चिह्नित करें',
      noAlerts: 'इस व्यवसाय के लिए अभी कोई सूचना नहीं है।',
      userAndBizProfile: 'उपयोगकर्ता व व्यवसाय प्रोफ़ाइल',
      subscriptionPlan: 'सब्सक्रिप्शन प्लान',
      signOut: 'साइन आउट',
      demoBannerPrefix: 'आप एक अलग',
      demoBannerWorkspace: 'डेमो कार्यक्षेत्र',
      demoBannerSuffix: 'देख रहे हैं जिसमें नमूना खुदरा रिकॉर्ड हैं।',
      demoBannerAction: 'अपना वास्तविक व्यवसाय कार्यक्षेत्र बनाएं',
      aiAssistantTitle: 'SmartKhata AI सहायक',
      fullView: 'पूर्ण दृश्य',
      planLabel: '{tier} प्लान',
      languageLabel: 'भाषा',
      chooseLanguage: 'प्रदर्शन भाषा चुनें',
    },
    categories: {
      sales: 'बिक्री आय',
      rent: 'दुकान / कार्यालय किराया',
      salaries: 'कर्मचारी वेतन',
      inventory: 'माल / स्टॉक खरीद',
      electricity: 'बिजली व उपयोगिता बिल',
      transportation: 'परिवहन व भाड़ा',
      other_income: 'अन्य आय',
      other_expense: 'अन्य खर्च',
    },
    paymentMethods: {
      cash: 'नकद',
      upi: 'UPI',
      bank_transfer: 'बैंक ट्रांसफर',
      card: 'कार्ड',
      credit: 'उधार (खाता)',
    },
    dashboard: {
      title: 'वित्तीय अवलोकन',
      subtitle: 'आपके व्यवसाय के वास्तविक रिकॉर्ड से गणना किए गए लाइव आंकड़े',
      presets: {
        today: 'आज',
        '7d': 'पिछले 7 दिन',
        month: 'इस महीने',
        all: 'कुल अवधि',
        custom: 'कस्टम',
      },
      dateTo: 'से',
      scanInvoice: 'बिल स्कैन करें',
      recordEntry: 'एंट्री दर्ज करें',
      quickBill: 'क्विक बिल',
      gallaTitle: 'आज का गल्ला व काउंटर मिलान',
      gallaSubtitle: 'आज की नकद आवक-जावक, UPI वसूली और खाता उधार का लाइव हिसाब',
      gallaCashDrawer: 'गल्ले में शुद्ध नकद',
      gallaCashBreakdown: 'आवक {inAmt} · जावक {outAmt}',
      gallaUpiCollected: 'आज की UPI वसूली',
      gallaBankCard: 'बैंक व कार्ड (आज)',
      gallaKhataToday: 'आज का खाता उधार',
      gallaKhataBreakdown: 'आज वसूली: {repaid}',
      budgetExceededBannerTitle: 'मासिक खर्च बजट सीमा पार हुई ({month})',
      budgetWarningBannerTitle: 'मासिक खर्च बजट सीमा के करीब ({month})',
      budgetExceededBannerMsg:
        'इस महीने का {spent} खर्च आपकी {limit} सीमा से {diff} अधिक हो गया है ({pct}% उपयोग)।',
      budgetWarningBannerMsg:
        'आपने अपने {limit} मासिक बजट का {pct}% ({spent}) उपयोग कर लिया है — {remaining} शेष है।',
      reviewExpenses: 'खर्च देखें',
      adjustBudget: 'बजट बदलें',
      totalRevenue: 'कुल आय (राजस्व)',
      vsLastMonth: 'पिछले महीने से {pct}',
      thisMonthLabel: 'इस महीने: {amount}',
      totalExpenses: 'कुल खर्च',
      acrossExpenseEntries: '{count} खर्च प्रविष्टियों में',
      netProfit: 'शुद्ध लाभ',
      marginLabel: 'मार्जिन: {pct}',
      pendingCustomerCredit: 'ग्राहकों पर बकाया उधार',
      transactionsAndDues: '{txCount} लेन-देन · {dueCount} सक्रिय बकाया',
      monthlyExpenseBudget: 'मासिक खर्च बजट',
      budgetSubtitle: 'आपकी निर्धारित सीमा के अनुसार वर्तमान माह के खर्च की निगरानी',
      statusExceeded: 'बजट सीमा पार',
      statusWarning: 'सीमा के करीब',
      statusWithin: 'बजट के भीतर',
      editBudget: 'बजट संपादित करें',
      setMonthlyBudget: 'मासिक बजट सेट करें',
      currentMonthExpenses: 'इस महीने का खर्च: {amount} ·',
      noBudgetConfigured: 'अभी कोई मासिक खर्च सीमा निर्धारित नहीं की गई है।',
      configureAlertThreshold: 'अलर्ट सीमा सेट करें',
      spentThisMonth: 'इस महीने का खर्च',
      monthlyLimit: 'मासिक सीमा',
      overBudgetBy: 'अतिरिक्त खर्च',
      remainingBudget: 'शेष बजट',
      utilizationAndAlert: 'उपयोग व चेतावनी',
      usedAlertAt: '{used}% उपयोग · {alert}% पर अलर्ट',
      topSpend: 'सर्वाधिक खर्च: {category} ({amount})',
      cashflowTitle: 'आय व खर्च नकदी प्रवाह',
      cashflowSubtitle: 'चयनित अवधि में दैनिक आवक बनाम जावक',
      viewMlForecast: 'ML पूर्वानुमान देखें',
      noTxPeriodTitle: 'इस अवधि में कोई लेन-देन नहीं',
      noTxPeriodDesc: 'नकदी प्रवाह रुझान देखने के लिए आय या खर्च की एंट्री जोड़ें।',
      addFirstTransaction: 'पहला लेन-देन जोड़ें',
      seriesRevenue: 'आय',
      seriesExpenses: 'खर्च',
      expenseBreakdownTitle: 'खर्च का विवरण',
      expenseBreakdownSubtitle: 'श्रेणी के अनुसार खर्च वितरण',
      noExpensesPeriod: 'इस अवधि में कोई खर्च दर्ज नहीं है।',
      recentTransactionsTitle: 'हाल के लेन-देन',
      viewAll: 'सभी देखें',
      noMatchingTransactions: 'इस फ़िल्टर से कोई लेन-देन मेल नहीं खाता।',
      colDate: 'दिनांक',
      colDescription: 'विवरण',
      colCategory: 'श्रेणी',
      colMethod: 'माध्यम',
      colAmount: 'राशि',
      lowStockTitle: 'कम स्टॉक चेतावनी',
      manageStock: 'स्टॉक प्रबंधित करें',
      allStockHealthy: 'सभी स्टॉक स्तर सामान्य हैं',
      addInventoryHint: 'रीऑर्डर सीमा ट्रैक करने के लिए इन्वेंटरी आइटम जोड़ें।',
      noLowStockHint: 'कोई भी SKU अपनी न्यूनतम सीमा से नीचे नहीं है।',
      skuPrefix: 'SKU {sku} · सीमा {threshold} {unit}',
      budgetModalTitle: 'मासिक खर्च बजट सेट करें',
      budgetModalSubtitle: 'खर्च सीमा पार होने पर तुरंत डैशबोर्ड व नोटिफिकेशन अलर्ट प्राप्त करें',
      budgetLimitLabel: 'मासिक खर्च सीमा (INR)',
      budgetThresholdLabel: 'प्रारंभिक चेतावनी सीमा (%)',
      budgetThresholdConfiguredHelp:
        'प्रारंभिक चेतावनी {warnAmount} पर और सीमा पार अलर्ट {limitAmount} से ऊपर सक्रिय होगा।',
      budgetThresholdDefaultHelp:
        '100% बजट से पहले चेतावनी के लिए प्रतिशत सेट करें (डिफ़ॉल्ट 80%)।',
      disableBudget: 'बजट बंद करें',
      cancel: 'रद्द करें',
      saveBudget: 'बजट सहेजें',
      saving: 'सहेजा जा रहा है...',
      invalidLimitError: 'कृपया ₹1 और ₹10,00,00,000 के बीच मान्य मासिक बजट राशि दर्ज करें।',
      invalidPctError: 'चेतावनी सीमा प्रतिशत 1% से 100% के बीच होना चाहिए।',
    },
    settingsLanguage: {
      title: 'प्रदर्शन भाषा (Language)',
      subtitle: 'डैशबोर्ड और नेविगेशन को अंग्रेज़ी, हिन्दी, मराठी, तेलुगु और तमिल में बदलें',
    },
  },

  mr: {
    nav: {
      dashboard: 'डॅशबोर्ड',
      transactions: 'व्यवहार',
      invoices: 'AI बिल स्कॅनर',
      khata: 'डिजिटल खाते',
      inventory: 'साठा (इन्व्हेंटरी)',
      forecast: 'विक्री अंदाज',
      assistant: 'AI सहाय्यक',
      reports: 'अहवाल व निर्यात',
      subscription: 'सबस्क्रिप्शन',
      settings: 'सेटिंग्ज व ऑडिट',
    },
    shell: {
      manageSubscription: 'सबस्क्रिप्शन व्यवस्थापित करा',
      selectBusiness: 'व्यवसाय निवडा',
      yourWorkspaces: 'तुमची व्यवसाय कार्यक्षेत्रे',
      demoWorkspaceTag: 'डेमो कार्यक्षेत्र',
      liveBooksTag: 'प्रत्यक्ष खाती',
      addBusinessOrDemo: 'नवीन व्यवसाय जोडा किंवा डेमो उघडा',
      searchPlaceholder: 'खतावणी, खाते, SKU शोधा...',
      khataDueMeta: 'खाते बाकी',
      askAi: 'AI ला विचारा',
      notificationsTitle: 'सूचना ({count} न वाचलेल्या)',
      markAllRead: 'सर्व वाचलेले म्हणून खूण करा',
      noAlerts: 'या व्यवसायासाठी अद्याप कोणतीही सूचना नाही.',
      userAndBizProfile: 'वापरकर्ता व व्यवसाय प्रोफाइल',
      subscriptionPlan: 'सबस्क्रिप्शन प्लॅन',
      signOut: 'बाहेर पडा',
      demoBannerPrefix: 'तुम्ही स्वतंत्र',
      demoBannerWorkspace: 'डेमो कार्यक्षेत्र',
      demoBannerSuffix: 'पाहत आहात ज्यात नमुना किरकोळ नोंदी आहेत.',
      demoBannerAction: 'तुमचे प्रत्यक्ष व्यवसाय कार्यक्षेत्र तयार करा',
      aiAssistantTitle: 'SmartKhata AI सहाय्यक',
      fullView: 'संपूर्ण दृश्य',
      planLabel: '{tier} प्लॅन',
      languageLabel: 'भाषा',
      chooseLanguage: 'प्रदर्शन भाषा निवडा',
    },
    categories: {
      sales: 'विक्री उत्पन्न',
      rent: 'दुकान / कार्यालय भाडे',
      salaries: 'कर्मचारी पगार',
      inventory: 'माल / साठा खरेदी',
      electricity: 'वीज व उपयुक्तता बिले',
      transportation: 'वाहतूक व मालभाडे',
      other_income: 'इतर उत्पन्न',
      other_expense: 'इतर खर्च',
    },
    paymentMethods: {
      cash: 'रोख',
      upi: 'UPI',
      bank_transfer: 'बँक ट्रान्सफर',
      card: 'कार्ड',
      credit: 'उधार (खाते)',
    },
    dashboard: {
      title: 'आर्थिक आढावा',
      subtitle: 'तुमच्या व्यवसायाच्या प्रत्यक्ष नोंदींवर आधारित थेट आकडेवारी',
      presets: {
        today: 'आज',
        '7d': 'मागील ७ दिवस',
        month: 'हा महिना',
        all: 'संपूर्ण काळ',
        custom: 'सानुकूल',
      },
      dateTo: 'ते',
      scanInvoice: 'बिल स्कॅन करा',
      recordEntry: 'नोंद करा',
      quickBill: 'त्वरित बिल',
      gallaTitle: 'आजचा गल्ला व काउंटर हिशोब',
      gallaSubtitle: 'आजची रोख आवक-जावक, UPI जमा आणि खाते उधारीचा थेट तपशील',
      gallaCashDrawer: 'गल्ल्यातील निव्वळ रोख',
      gallaCashBreakdown: 'आवक {inAmt} · जावक {outAmt}',
      gallaUpiCollected: 'आजची UPI वसुली',
      gallaBankCard: 'बँक व कार्ड (आज)',
      gallaKhataToday: 'आज दिलेली उधारी',
      gallaKhataBreakdown: 'आज जमा: {repaid}',
      budgetExceededBannerTitle: 'मासिक खर्च बजेट मर्यादा ओलांडली ({month})',
      budgetWarningBannerTitle: 'मासिक खर्च बजेट मर्यादेजवळ ({month})',
      budgetExceededBannerMsg:
        'चालू महिन्याचा {spent} खर्च तुमच्या {limit} मर्यादेपेक्षा {diff} ने जास्त झाला आहे ({pct}% वापर).',
      budgetWarningBannerMsg:
        'तुम्ही तुमच्या {limit} मासिक बजेटपैकी {pct}% ({spent}) वापरले आहे — {remaining} शिल्लक आहे.',
      reviewExpenses: 'खर्च तपासा',
      adjustBudget: 'बजेट बदला',
      totalRevenue: 'एकूण उत्पन्न',
      vsLastMonth: 'मागील महिन्यापेक्षा {pct}',
      thisMonthLabel: 'हा महिना: {amount}',
      totalExpenses: 'एकूण खर्च',
      acrossExpenseEntries: '{count} खर्च नोंदींमधून',
      netProfit: 'निव्वळ नफा',
      marginLabel: 'नफा प्रमाण: {pct}',
      pendingCustomerCredit: 'ग्राहकांकडील येणे बाकी',
      transactionsAndDues: '{txCount} व्यवहार · {dueCount} प्रलंबित बाकी',
      monthlyExpenseBudget: 'मासिक खर्च बजेट',
      budgetSubtitle: 'तुमच्या ठरवलेल्या मर्यादेनुसार चालू महिन्याच्या खर्चावर लक्ष ठेवते',
      statusExceeded: 'मर्यादा ओलांडली',
      statusWarning: 'मर्यादेजवळ',
      statusWithin: 'बजेटमध्ये',
      editBudget: 'बजेट बदला',
      setMonthlyBudget: 'मासिक बजेट सेट करा',
      currentMonthExpenses: 'चालू महिन्याचा खर्च: {amount} ·',
      noBudgetConfigured: 'अद्याप कोणतीही मासिक खर्च मर्यादा सेट केलेली नाही.',
      configureAlertThreshold: 'सूचना मर्यादा सेट करा',
      spentThisMonth: 'या महिन्याचा खर्च',
      monthlyLimit: 'मासिक मर्यादा',
      overBudgetBy: 'अतिरिक्त खर्च',
      remainingBudget: 'उर्वरित बजेट',
      utilizationAndAlert: 'वापर व सूचना',
      usedAlertAt: '{used}% वापरले · {alert}% वर सूचना',
      topSpend: 'सर्वाधिक खर्च: {category} ({amount})',
      cashflowTitle: 'उत्पन्न व खर्च रोख प्रवाह',
      cashflowSubtitle: 'निवडलेल्या कालावधीतील दैनंदिन आवक विरुद्ध जावक',
      viewMlForecast: 'ML अंदाज पहा',
      noTxPeriodTitle: 'या कालावधीत कोणतेही व्यवहार नाहीत',
      noTxPeriodDesc: 'रोख प्रवाहाचा कल पाहण्यासाठी उत्पन्न किंवा खर्चाची नोंद जोडा.',
      addFirstTransaction: 'पहिला व्यवहार जोडा',
      seriesRevenue: 'उत्पन्न',
      seriesExpenses: 'खर्च',
      expenseBreakdownTitle: 'खर्चाचे वर्गीकरण',
      expenseBreakdownSubtitle: 'वर्गवारीनुसार खर्चाचे वितरण',
      noExpensesPeriod: 'या कालावधीत कोणताही खर्च नोंदवलेला नाही.',
      recentTransactionsTitle: 'अलीकडील व्यवहार',
      viewAll: 'सर्व पहा',
      noMatchingTransactions: 'या फिल्टरशी जुळणारे व्यवहार नाहीत.',
      colDate: 'दिनांक',
      colDescription: 'तपशील',
      colCategory: 'वर्ग',
      colMethod: 'पद्धत',
      colAmount: 'रक्कम',
      lowStockTitle: 'कमी साठा सूचना',
      manageStock: 'साठा व्यवस्थापित करा',
      allStockHealthy: 'सर्व साठा पातळी योग्य आहे',
      addInventoryHint: 'पुनर्मागणी मर्यादा पाहण्यासाठी वस्तू साठ्यात जोडा.',
      noLowStockHint: 'सध्या कोणतीही वस्तू किमान मर्यादेखाली नाही.',
      skuPrefix: 'SKU {sku} · मर्यादा {threshold} {unit}',
      budgetModalTitle: 'मासिक खर्च बजेट सेट करा',
      budgetModalSubtitle: 'खर्च मर्यादा ओलांडल्यास डॅशबोर्ड व सूचनांमध्ये त्वरित इशारा मिळवा',
      budgetLimitLabel: 'मासिक खर्च मर्यादा (INR)',
      budgetThresholdLabel: 'पूर्वसूचना मर्यादा (%)',
      budgetThresholdConfiguredHelp:
        'पूर्वसूचना {warnAmount} वर आणि मर्यादा ओलांडल्याचा इशारा {limitAmount} वर दिला जाईल.',
      budgetThresholdDefaultHelp:
        '100% बजेटपूर्वी इशाऱ्यासाठी टक्केवारी सेट करा (डीफॉल्ट 80%).',
      disableBudget: 'बजेट बंद करा',
      cancel: 'रद्द करा',
      saveBudget: 'बजेट जतन करा',
      saving: 'जतन होत आहे...',
      invalidLimitError: 'कृपया ₹1 ते ₹10,00,00,000 दरम्यान वैध मासिक बजेट रक्कम भरा.',
      invalidPctError: 'सूचना टक्केवारी 1% ते 100% दरम्यान असणे आवश्यक आहे.',
    },
    settingsLanguage: {
      title: 'प्रदर्शन भाषा (Language)',
      subtitle: 'डॅशबोर्ड आणि मेनू इंग्रजी, हिंदी, मराठी, तेलुगू किंवा तमिळमध्ये बदला',
    },
  },

  te: {
    nav: {
      dashboard: 'డ్యాష్‌బోర్డ్',
      transactions: 'లావాదేవీలు',
      invoices: 'AI బిల్ స్కానర్',
      khata: 'డిజిటల్ ఖాతా',
      inventory: 'స్టాక్ / ఇన్వెంటరీ',
      forecast: 'అమ్మకాల అంచనా',
      assistant: 'AI సహాయకుడు',
      reports: 'నివేదికలు & ఎగుమతి',
      subscription: 'సబ్‌స్క్రిప్షన్',
      settings: 'సెట్టింగ్‌లు & ఆడిట్',
    },
    shell: {
      manageSubscription: 'సబ్‌స్క్రిప్షన్ నిర్వహించండి',
      selectBusiness: 'వ్యాపారాన్ని ఎంచుకోండి',
      yourWorkspaces: 'మీ వ్యాపార ఖాతాలు',
      demoWorkspaceTag: 'డెమో ఖాతా',
      liveBooksTag: 'లైవ్ ఖాతాలు',
      addBusinessOrDemo: 'కొత్త వ్యాపారం జోడించండి లేదా డెమో చూడండి',
      searchPlaceholder: 'ఖాతా, లెడ్జర్, SKU వెతకండి...',
      khataDueMeta: 'ఖాతా బాకీ',
      askAi: 'AI ని అడగండి',
      notificationsTitle: 'నోటిఫికేషన్లు ({count} చదవనివి)',
      markAllRead: 'అన్నీ చదివినట్లు గుర్తించు',
      noAlerts: 'ఈ వ్యాపారానికి ఇంకా హెచ్చరికలు లేవు.',
      userAndBizProfile: 'వినియోగదారు & వ్యాపార ప్రొఫైల్',
      subscriptionPlan: 'సబ్‌స్క్రిప్షన్ ప్లాన్',
      signOut: 'సైన్ అవుట్',
      demoBannerPrefix: 'మీరు ప్రత్యేకమైన',
      demoBannerWorkspace: 'డెమో వ్యాపార ఖాతాను',
      demoBannerSuffix: 'నమూనా రిటైల్ రికార్డులతో చూస్తున్నారు.',
      demoBannerAction: 'మీ అసలు వ్యాపార ఖాతాను సృష్టించండి',
      aiAssistantTitle: 'SmartKhata AI సహాయకుడు',
      fullView: 'పూర్తి వీక్షణ',
      planLabel: '{tier} ప్లాన్',
      languageLabel: 'భాష',
      chooseLanguage: 'ప్రదర్శన భాషను ఎంచుకోండి',
    },
    categories: {
      sales: 'అమ్మకాల ఆదాయం',
      rent: 'షాపు / ఆఫీసు అద్దె',
      salaries: 'సిబ్బంది జీతాలు',
      inventory: 'సరుకు కొనుగోలు',
      electricity: 'విద్యుత్ & యుటిలిటీ బిల్లులు',
      transportation: 'రవాణా & సరుకు ఛార్జీలు',
      other_income: 'ఇతర ఆదాయం',
      other_expense: 'ఇతర ఖర్చులు',
    },
    paymentMethods: {
      cash: 'నగదు',
      upi: 'UPI',
      bank_transfer: 'బ్యాంక్ బదిలీ',
      card: 'కార్డు',
      credit: 'అరువు (ఖాతా)',
    },
    dashboard: {
      title: 'ఆర్థిక అవలోకనం',
      subtitle: 'మీ వ్యాపార రికార్డుల నుండి నేరుగా లెక్కించబడిన ప్రత్యక్ష గణాంకాలు',
      presets: {
        today: 'ఈ రోజు',
        '7d': 'గత 7 రోజులు',
        month: 'ఈ నెల',
        all: 'మొత్తం సమయం',
        custom: 'కస్టమ్',
      },
      dateTo: 'నుండి',
      scanInvoice: 'బిల్ స్కాన్ చేయండి',
      recordEntry: 'నమోదు చేయండి',
      quickBill: 'క్విక్ బిల్',
      gallaTitle: 'నేటి కౌంటర్ & గల్లా లెక్క',
      gallaSubtitle: 'ఈ రోజు నగదు పెట్టె నిల్వ, UPI వసూళ్లు మరియు ఖాతా అరువు వివరాలు',
      gallaCashDrawer: 'గల్లాలో నికర నగదు',
      gallaCashBreakdown: 'వచ్చింది {inAmt} · ఖర్చు {outAmt}',
      gallaUpiCollected: 'నేటి UPI వసూళ్లు',
      gallaBankCard: 'బ్యాంక్ & కార్డ్ (నేడు)',
      gallaKhataToday: 'నేడు ఇచ్చిన అరువు',
      gallaKhataBreakdown: 'నేడు వసూలు: {repaid}',
      budgetExceededBannerTitle: 'నెలవారీ ఖర్చు బడ్జెట్ మించిపోయింది ({month})',
      budgetWarningBannerTitle: 'నెలవారీ ఖర్చు బడ్జెట్ పరిమితికి దగ్గరలో ఉంది ({month})',
      budgetExceededBannerMsg:
        'ఈ నెల ఖర్చు {spent} మీ {limit} పరిమితిని {diff} మేర దాటింది ({pct}% వినియోగం).',
      budgetWarningBannerMsg:
        'మీరు మీ {limit} నెలవారీ బడ్జెట్‌లో {pct}% ({spent}) ఉపయోగించారు — {remaining} మిగిలి ఉంది.',
      reviewExpenses: 'ఖర్చులు చూడండి',
      adjustBudget: 'బడ్జెట్ మార్చండి',
      totalRevenue: 'మొత్తం ఆదాయం',
      vsLastMonth: 'గత నెలతో పోలిస్తే {pct}',
      thisMonthLabel: 'ఈ నెల: {amount}',
      totalExpenses: 'మొత్తం ఖర్చులు',
      acrossExpenseEntries: '{count} ఖర్చు నమోదులలో',
      netProfit: 'నికర లాభం',
      marginLabel: 'మార్జిన్: {pct}',
      pendingCustomerCredit: 'కస్టమర్ల నుండి రావాల్సిన బాకీ',
      transactionsAndDues: '{txCount} లావాదేవీలు · {dueCount} బాకీలు',
      monthlyExpenseBudget: 'నెలవారీ ఖర్చు బడ్జెట్',
      budgetSubtitle: 'మీరు నిర్ణయించిన ఖర్చు పరిమితితో ఈ నెల ఖర్చులను ట్రాక్ చేస్తుంది',
      statusExceeded: 'బడ్జెట్ దాటింది',
      statusWarning: 'పరిమితికి దగ్గరలో',
      statusWithin: 'బడ్జెట్‌లో ఉంది',
      editBudget: 'బడ్జెట్ మార్చండి',
      setMonthlyBudget: 'నెలవారీ బడ్జెట్ సెట్ చేయండి',
      currentMonthExpenses: 'ఈ నెల ఖర్చులు: {amount} ·',
      noBudgetConfigured: 'ఇంకా నెలవారీ ఖర్చు పరిమితి సెట్ చేయబడలేదు.',
      configureAlertThreshold: 'హెచ్చరిక పరిమితిని సెట్ చేయండి',
      spentThisMonth: 'ఈ నెల ఖర్చు',
      monthlyLimit: 'నెలవారీ పరిమితి',
      overBudgetBy: 'అదనపు ఖర్చు',
      remainingBudget: 'మిగిలిన బడ్జెట్',
      utilizationAndAlert: 'వినియోగం & హెచ్చరిక',
      usedAlertAt: '{used}% వాడకం · {alert}% వద్ద హెచ్చరిక',
      topSpend: 'అధిక ఖర్చు: {category} ({amount})',
      cashflowTitle: 'ఆదాయం & ఖర్చుల నగదు ప్రవాహం',
      cashflowSubtitle: 'ఎంచుకున్న కాలంలో రోజువారీ ఆదాయం vs ఖర్చు',
      viewMlForecast: 'ML అంచనా చూడండి',
      noTxPeriodTitle: 'ఈ కాలంలో లావాదేవీలు లేవు',
      noTxPeriodDesc: 'నగదు ప్రవాహ ధోరణిని చూడటానికి ఆదాయం లేదా ఖర్చు నమోదు చేయండి.',
      addFirstTransaction: 'మొదటి లావాదేవీ జోడించండి',
      seriesRevenue: 'ఆదాయం',
      seriesExpenses: 'ఖర్చులు',
      expenseBreakdownTitle: 'ఖర్చుల విభజన',
      expenseBreakdownSubtitle: 'వర్గం వారీగా ఖర్చుల పంపిణీ',
      noExpensesPeriod: 'ఈ కాలంలో ఖర్చులు ఏవీ నమోదు కాలేదు.',
      recentTransactionsTitle: 'ఇటీవలి లావాదేవీలు',
      viewAll: 'అన్నీ చూడండి',
      noMatchingTransactions: 'ఈ ఫిల్టర్‌కు సరిపోయే లావాదేవీలు లేవు.',
      colDate: 'తేదీ',
      colDescription: 'వివరణ',
      colCategory: 'వర్గం',
      colMethod: 'చెల్లింపు విధానం',
      colAmount: 'మొత్తం',
      lowStockTitle: 'తక్కువ స్టాక్ హెచ్చరికలు',
      manageStock: 'స్టాక్ నిర్వహించండి',
      allStockHealthy: 'అన్ని స్టాక్ స్థాయిలు సరిగ్గా ఉన్నాయి',
      addInventoryHint: 'రీఆర్డర్ పరిమితులను ట్రాక్ చేయడానికి వస్తువులను జోడించండి.',
      noLowStockHint: 'కనీస పరిమితి కంటే తక్కువగా ఉన్న వస్తువులు ఏవీ లేవు.',
      skuPrefix: 'SKU {sku} · పరిమితి {threshold} {unit}',
      budgetModalTitle: 'నెలవారీ ఖర్చు బడ్జెట్ సెట్ చేయండి',
      budgetModalSubtitle: 'ఖర్చులు పరిమితి దాటినప్పుడు డ్యాష్‌బోర్డ్ & నోటిఫికేషన్ అలర్ట్‌లు పొందండి',
      budgetLimitLabel: 'నెలవారీ ఖర్చు పరిమితి (INR)',
      budgetThresholdLabel: 'ముందస్తు హెచ్చరిక పరిమితి (%)',
      budgetThresholdConfiguredHelp:
        'ముందస్తు హెచ్చరిక {warnAmount} వద్ద, పరిమితి మించిన అలర్ట్ {limitAmount} పైన వస్తుంది.',
      budgetThresholdDefaultHelp:
        '100% బడ్జెట్‌కు ముందే హెచ్చరిక కోసం శాతం సెట్ చేయండి (డిఫాల్ట్ 80%).',
      disableBudget: 'బడ్జెట్ ఆఫ్ చేయండి',
      cancel: 'రద్దు చేయండి',
      saveBudget: 'బడ్జెట్ సేవ్ చేయండి',
      saving: 'సేవ్ అవుతోంది...',
      invalidLimitError: 'దయచేసి ₹1 నుండి ₹10,00,00,000 మధ్య సరైన బడ్జెట్ మొత్తాన్ని నమోదు చేయండి.',
      invalidPctError: 'హెచ్చరిక శాతం 1% నుండి 100% మధ్య ఉండాలి.',
    },
    settingsLanguage: {
      title: 'ప్రదర్శన భాష (Language)',
      subtitle: 'డ్యాష్‌బోర్డ్ & నావిగేషన్‌ను ఇంగ్లీష్, హిందీ, మరాఠీ, తెలుగు లేదా తమిళంలోకి మార్చండి',
    },
  },

  ta: {
    nav: {
      dashboard: 'டாஷ்போர்டு',
      transactions: 'பரிவர்த்தனைகள்',
      invoices: 'AI பில் ஸ்கேனர்',
      khata: 'டிஜிட்டல் கடன் கணக்கு',
      inventory: 'சரக்கு இருப்பு',
      forecast: 'விற்பனை கணிப்பு',
      assistant: 'AI உதவியாளர்',
      reports: 'அறிக்கைகள் & ஏற்றுமதி',
      subscription: 'சந்தா திட்டம்',
      settings: 'அமைப்புகள் & தணிக்கை',
    },
    shell: {
      manageSubscription: 'சந்தாவை நிர்வகி',
      selectBusiness: 'வணிகத்தைத் தேர்ந்தெடு',
      yourWorkspaces: 'உங்கள் வணிக கணக்குகள்',
      demoWorkspaceTag: 'மாதிரி கணக்கு',
      liveBooksTag: 'நேரடி கணக்கு',
      addBusinessOrDemo: 'புதிய வணிகம் சேர் அல்லது மாதிரி பார்',
      searchPlaceholder: 'பேரேடு, கடன் கணக்கு, SKU தேடு...',
      khataDueMeta: 'கடன் நிலுவை',
      askAi: 'AI-யிடம் கேள்',
      notificationsTitle: 'அறிவிப்புகள் ({count} படிக்காதவை)',
      markAllRead: 'அனைத்தையும் படித்ததாகக் குறி',
      noAlerts: 'இந்த வணிகத்திற்கு இன்னும் அறிவிப்புகள் இல்லை.',
      userAndBizProfile: 'பயனர் & வணிக விவரம்',
      subscriptionPlan: 'சந்தா திட்டம்',
      signOut: 'வெளியேறு',
      demoBannerPrefix: 'நீங்கள் தனிப்படுத்தப்பட்ட',
      demoBannerWorkspace: 'மாதிரி கணக்கை',
      demoBannerSuffix: 'மாதிரி சில்லறை பதிவுகளுடன் பார்க்கிறீர்கள்.',
      demoBannerAction: 'உங்கள் உண்மையான வணிக கணக்கை உருவாக்கவும்',
      aiAssistantTitle: 'SmartKhata AI உதவியாளர்',
      fullView: 'முழு காட்சி',
      planLabel: '{tier} திட்டம்',
      languageLabel: 'மொழி',
      chooseLanguage: 'காட்சி மொழியைத் தேர்ந்தெடுக்கவும்',
    },
    categories: {
      sales: 'விற்பனை வருவாய்',
      rent: 'கடை / அலுவலக வாடகை',
      salaries: 'ஊழியர் சம்பளம்',
      inventory: 'சரக்கு கொள்முதல்',
      electricity: 'மின்சாரம் & பயன்பாட்டு கட்டணம்',
      transportation: 'போக்குவரத்து & சரக்கு கட்டணம்',
      other_income: 'இதர வருமானம்',
      other_expense: 'இதர செலவுகள்',
    },
    paymentMethods: {
      cash: 'ரொக்கம்',
      upi: 'UPI',
      bank_transfer: 'வங்கி பரிமாற்றம்',
      card: 'கார்டு',
      credit: 'கடன் (கணக்கு)',
    },
    dashboard: {
      title: 'நிதி கண்ணோட்டம்',
      subtitle: 'உங்கள் வணிகப் பதிவுகளிலிருந்து நேரடியாகக் கணக்கிடப்படும் நேரடி அளவீடுகள்',
      presets: {
        today: 'இன்று',
        '7d': 'கடந்த 7 நாட்கள்',
        month: 'இந்த மாதம்',
        all: 'முழு காலம்',
        custom: 'விருப்பத் தேதி',
      },
      dateTo: 'முதல்',
      scanInvoice: 'பில் ஸ்கேன் செய்',
      recordEntry: 'பதிவு செய்',
      quickBill: 'விரைவு பில்',
      gallaTitle: 'இன்றைய கல்லா & கவுண்டர் கணக்கு',
      gallaSubtitle: 'இன்றைய ரொக்க இருப்பு, UPI வசூல் மற்றும் கடன் கணக்கு விவரங்கள்',
      gallaCashDrawer: 'கல்லாவில் நிகர ரொக்கம்',
      gallaCashBreakdown: 'வரவு {inAmt} · செலவு {outAmt}',
      gallaUpiCollected: 'இன்றைய UPI வசூல்',
      gallaBankCard: 'வங்கி & கார்டு (இன்று)',
      gallaKhataToday: 'இன்று கொடுத்த கடன்',
      gallaKhataBreakdown: 'இன்று வசூல்: {repaid}',
      budgetExceededBannerTitle: 'மாதாந்திர செலவு பட்ஜெட் தாண்டியது ({month})',
      budgetWarningBannerTitle: 'மாதாந்திர செலவு பட்ஜெட் வரம்பை நெருங்குகிறது ({month})',
      budgetExceededBannerMsg:
        'நடப்பு மாதச் செலவு {spent} உங்கள் {limit} வரம்பை விட {diff} அதிகமாகியுள்ளது ({pct}% பயன்பாடு).',
      budgetWarningBannerMsg:
        'உங்கள் {limit} மாதாந்திர பட்ஜெட்டில் {pct}% ({spent}) பயன்படுத்தப்பட்டுள்ளது — {remaining} மீதமுள்ளது.',
      reviewExpenses: 'செலவுகளைப் பார்',
      adjustBudget: 'பட்ஜெட்டை மாற்று',
      totalRevenue: 'மொத்த வருவாய்',
      vsLastMonth: 'கடந்த மாதத்தை விட {pct}',
      thisMonthLabel: 'இந்த மாதம்: {amount}',
      totalExpenses: 'மொத்த செலவுகள்',
      acrossExpenseEntries: '{count} செலவு பதிவுகளில்',
      netProfit: 'நிகர லாபம்',
      marginLabel: 'லாப விகிதம்: {pct}',
      pendingCustomerCredit: 'வாடிக்கையாளர் கடன் நிலுவை',
      transactionsAndDues: '{txCount} பரிவர்த்தனைகள் · {dueCount} நிலுவைகள்',
      monthlyExpenseBudget: 'மாதாந்திர செலவு பட்ஜெட்',
      budgetSubtitle: 'உங்கள் நிர்ணயிக்கப்பட்ட வரம்புடன் நடப்பு மாதச் செலவுகளைக் கண்காணிக்கிறது',
      statusExceeded: 'வரம்பைத் தாண்டியது',
      statusWarning: 'வரம்பை நெருங்குகிறது',
      statusWithin: 'பட்ஜெட்டிற்குள்',
      editBudget: 'பட்ஜெட்டை மாற்று',
      setMonthlyBudget: 'மாதாந்திர பட்ஜெட் அமை',
      currentMonthExpenses: 'இந்த மாதச் செலவுகள்: {amount} ·',
      noBudgetConfigured: 'மாதாந்திர செலவு வரம்பு இன்னும் அமைக்கப்படவில்லை.',
      configureAlertThreshold: 'எச்சரிக்கை வரம்பை அமைக்கவும்',
      spentThisMonth: 'இந்த மாதச் செலவு',
      monthlyLimit: 'மாதாந்திர வரம்பு',
      overBudgetBy: 'கூடுதல் செலவு',
      remainingBudget: 'மீதமுள்ள பட்ஜெட்',
      utilizationAndAlert: 'பயன்பாடு & எச்சரிக்கை',
      usedAlertAt: '{used}% பயன்பாடு · {alert}%-இல் எச்சரிக்கை',
      topSpend: 'அதிக செலவு: {category} ({amount})',
      cashflowTitle: 'வருவாய் & செலவு பணப்புழக்கம்',
      cashflowSubtitle: 'தேர்ந்தெடுக்கப்பட்ட காலத்திற்கான தினசரி வரவு மற்றும் செலவு',
      viewMlForecast: 'ML கணிப்பைப் பார்',
      noTxPeriodTitle: 'இந்த காலத்தில் பரிவர்த்தனைகள் இல்லை',
      noTxPeriodDesc: 'பணப்புழக்கப் போக்குகளைக் காண வருமானம் அல்லது செலவுப் பதிவுகளைச் சேர்க்கவும்.',
      addFirstTransaction: 'முதல் பதிவைச் சேர்க்கவும்',
      seriesRevenue: 'வருவாய்',
      seriesExpenses: 'செலவுகள்',
      expenseBreakdownTitle: 'செலவுப் பிரிவு',
      expenseBreakdownSubtitle: 'வகை வாரியான செலவுப் பகிர்வு',
      noExpensesPeriod: 'இந்த காலத்தில் செலவுப் பதிவுகள் எதுவும் இல்லை.',
      recentTransactionsTitle: 'சமீபத்திய பரிவர்த்தனைகள்',
      viewAll: 'அனைத்தையும் பார்',
      noMatchingTransactions: 'இந்த வடிகட்டிக்குப் பொருந்தும் பரிவர்த்தனைகள் இல்லை.',
      colDate: 'தேதி',
      colDescription: 'விவரம்',
      colCategory: 'வகை',
      colMethod: 'முறை',
      colAmount: 'தொகை',
      lowStockTitle: 'குறைந்த சரக்கு எச்சரிக்கை',
      manageStock: 'சரக்கை நிர்வகி',
      allStockHealthy: 'அனைத்து சரக்கு அளவுகளும் சரியாக உள்ளன',
      addInventoryHint: 'மறுஆர்டர் வரம்புகளைக் கண்காணிக்க பொருட்களைச் சேர்க்கவும்.',
      noLowStockHint: 'குறைந்தபட்ச வரம்பிற்குக் கீழே எந்தப் பொருளும் இல்லை.',
      skuPrefix: 'SKU {sku} · வரம்பு {threshold} {unit}',
      budgetModalTitle: 'மாதாந்திர செலவு பட்ஜெட்டை அமைக்கவும்',
      budgetModalSubtitle: 'செலவு வரம்பைத் தாண்டும்போது உடனடி டாஷ்போர்டு & அறிவிப்புகளைப் பெறுங்கள்',
      budgetLimitLabel: 'மாதாந்திர செலவு வரம்பு (INR)',
      budgetThresholdLabel: 'முன்கூட்டிய எச்சரிக்கை அளவு (%)',
      budgetThresholdConfiguredHelp:
        'முன்கூட்டிய எச்சரிக்கை {warnAmount}-இலும், வரம்பு மீறிய எச்சரிக்கை {limitAmount}-க்கு மேலும் வரும்.',
      budgetThresholdDefaultHelp:
        '100% பட்ஜெட்டுக்கு முன் எச்சரிக்கை பெற சதவீதத்தை அமைக்கவும் (இயல்புநிலை 80%).',
      disableBudget: 'பட்ஜெட்டை முடக்கு',
      cancel: 'ரத்து செய்',
      saveBudget: 'பட்ஜெட்டைச் சேமி',
      saving: 'சேமிக்கிறது...',
      invalidLimitError: '₹1 முதல் ₹10,00,00,000 வரையிலான சரியான மாதாந்திர பட்ஜெட் தொகையை உள்ளிடவும்.',
      invalidPctError: 'எச்சரிக்கை சதவீதம் 1% முதல் 100% வரை இருக்க வேண்டும்.',
    },
    settingsLanguage: {
      title: 'காட்சி மொழி (Language)',
      subtitle: 'டாஷ்போர்டு & மெனுவை ஆங்கிலம், இந்தி, மராத்தி, தெலுங்கு அல்லது தமிழில் மாற்றவும்',
    },
  },
};
