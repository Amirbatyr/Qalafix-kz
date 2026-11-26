import type {
  IssueCategory,
  IssuePriority,
  IssueStatus,
  Language,
} from '../types/qalafix.ts';

export const TRANSLATIONS: Record<
  Language,
  {
    brand: string;
    slogan: string;
    nav: {
      home: string;
      map: string;
      forum: string;
      analytics: string;
      howItWorks: string;
      about: string;
      cabinet: string;
      admin: string;
      report: string;
      login: string;
      logout: string;
    };
    hero: {
      title: string;
      subtitle: string;
      openMap: string;
      reportIssue: string;
      almatyLiveLabel: string;
      quickJump: string;
      clickMarkerHint: string;
    };
    stats: {
      total: string;
      inProgress: string;
      resolved: string;
      cities: string;
      demoBadge: string;
      demoNote: string;
    };
    home: {
      latestTitle: string;
      latestSubtitle: string;
      viewAllOnMap: string;
      viewDetails: string;
      howTitle: string;
      howSubtitle: string;
      step1Title: string;
      step1Desc: string;
      step2Title: string;
      step2Desc: string;
      step3Title: string;
      step3Desc: string;
      aboutTitle: string;
      aboutDesc1: string;
      aboutDesc2: string;
      aboutTransparencyTitle: string;
      aboutTransparencyDesc: string;
    };
    categories: Record<IssueCategory | 'all', string>;
    statuses: Record<IssueStatus | 'all', string>;
    priorities: Record<IssuePriority, string>;
    map: {
      searchPlaceholder: string;
      searchBtn: string;
      allCities: string;
      resetFilters: string;
      selectAreaBtn: string;
      areaActive: string;
      heatmapToggle: string;
      foundCount: string;
      noIssuesFound: string;
      clickMapToFilter: string;
      areaRadiusLabel: string;
    };
    issue: {
      demoWarningTitle: string;
      demoWarningDesc: string;
      confirmBtn: string;
      confirmedBtn: string;
      subscribeBtn: string;
      subscribedBtn: string;
      addInfoBtn: string;
      reportSimilarBtn: string;
      coordinates: string;
      address: string;
      createdAt: string;
      priority: string;
      priorityNote: string;
      confirmations: string;
      sourceType: string;
      sourceDemo: string;
      sourcePhoto: string;
      sourceMap: string;
      timelineTitle: string;
      commentsTitle: string;
      commentPlaceholder: string;
      sendComment: string;
      loginToInteract: string;
      addInfoPlaceholder: string;
      saveInfo: string;
      noComments: string;
    };
    report: {
      modalTitle: string;
      optionA: string;
      optionB: string;
      uploadPhotoLabel: string;
      analyzeWithAi: string;
      analyzingAi: string;
      aiResultTitle: string;
      aiDisclaimerDefault: string;
      titleLabel: string;
      categoryLabel: string;
      priorityLabel: string;
      cityLabel: string;
      districtLabel: string;
      addressLabel: string;
      descriptionLabel: string;
      pickOnMapHint: string;
      searchStreetPlaceholder: string;
      duplicateAlertTitle: string;
      duplicateAlertDesc: string;
      submitBtn: string;
      submitting: string;
      loginRequired: string;
      successToast: string;
      photoChecking: string;
      photoAuthentic: string;
      photoRejectedTitle: string;
      photoReplaceHint: string;
    };
    analytics: {
      title: string;
      subtitle: string;
      demoBanner: string;
      totalCard: string;
      resolvedCard: string;
      reviewCard: string;
      progressCard: string;
      byCategoryTitle: string;
      byDistrictTitle: string;
      timelineTitle: string;
      hotspotsTitle: string;
      recurringTitle: string;
      aiInsightsTitle: string;
      generateAiInsights: string;
      assistantTitle: string;
      assistantSubtitle: string;
      assistantPlaceholder: string;
      assistantAskBtn: string;
      assistantEmpty: string;
    };
    cabinet: {
      title: string;
      subtitle: string;
      tabMyIssues: string;
      tabSubscriptions: string;
      tabNotifications: string;
      markAllRead: string;
      editBtn: string;
      editOnlyDetected: string;
      emptyIssues: string;
      emptySubscriptions: string;
      emptyNotifications: string;
    };
    admin: {
      title: string;
      subtitle: string;
      tabModeration: string;
      tabUsers: string;
      accessDenied: string;
      updateStatus: string;
      updatePhotoLabel: string;
      adminCommentPlaceholder: string;
      saveChanges: string;
      checkDuplicates: string;
      approveReview: string;
      rejectIssue: string;
    };
    auth: {
      loginTab: string;
      registerTab: string;
      adminTab: string;
      nameLabel: string;
      emailLabel: string;
      passwordLabel: string;
      adminPasscodeLabel: string;
      loginBtn: string;
      registerBtn: string;
      adminClaimTitle: string;
      adminClaimDesc: string;
      adminClaimBtn: string;
      adminLoginBtn: string;
    };
    common: {
      close: string;
      cancel: string;
      save: string;
      back: string;
      loading: string;
      errorGeneric: string;
      demoTag: string;
    };
    forum: {
      title: string;
      subtitle: string;
      newTopicBtn: string;
      searchPlaceholder: string;
      allTopics: string;
      allDistricts: string;
      sortLatest: string;
      sortPopular: string;
      sortDiscussed: string;
      topics: {
        complaint: string;
        discussion: string;
        proposal: string;
        question: string;
      };
      supportBtn: string;
      supportedBtn: string;
      repliesCount: string;
      linkedIssue: string;
      openOnMap: string;
      repliesTitle: string;
      noReplies: string;
      replyPlaceholder: string;
      sendReply: string;
      loginToParticipate: string;
      loginBtn: string;
      deletePost: string;
      emptyList: string;
      selectThreadHint: string;
      modalTitle: string;
      fieldTopicType: string;
      fieldDistrict: string;
      fieldRelatedIssue: string;
      noRelatedIssue: string;
      fieldTitle: string;
      titlePlaceholder: string;
      fieldContent: string;
      contentPlaceholder: string;
      publishBtn: string;
      publishing: string;
      statsThreads: string;
      statsReplies: string;
      statsSupports: string;
      pinnedLabel: string;
      backToList: string;
    };
  }
> = {
  ru: {
    brand: 'QalaFix KZ',
    slogan: 'Городские проблемы. Прозрачные решения.',
    nav: {
      home: 'Главная',
      map: 'Карта проблем',
      forum: 'Форум',
      analytics: 'Аналитика',
      howItWorks: 'Как работает',
      about: 'О проекте',
      cabinet: 'Мои обращения',
      admin: 'Админ-панель',
      report: 'Сообщить о проблеме',
      login: 'Войти',
      logout: 'Выйти',
    },
    hero: {
      title: 'Узнай, что происходит в твоём городе',
      subtitle:
        'Находите городские проблемы, отслеживайте их решение и помогайте делать города Казахстана лучше.',
      openMap: 'Открыть карту',
      reportIssue: 'Сообщить о проблеме',
      almatyLiveLabel: 'Алматы · 3D карта проблем по всем 8 районам',
      quickJump: 'Быстрый переход:',
      clickMarkerHint: 'Нажмите на любой маркер для просмотра карточки',
    },
    stats: {
      total: 'Всего зарегистрировано проблем',
      inProgress: 'В процессе решения',
      resolved: 'Решённые проблемы',
      cities: 'Городов на платформе',
      demoBadge: 'Демонстрационные данные',
      demoNote:
        'Показатели включают тестовые записи для демонстрации платформы и реальные обращения пользователей.',
    },
    home: {
      latestTitle: 'Последние обращения на карте',
      latestSubtitle:
        'Актуальные сигналы по дорогам, освещению, тротуарам и благоустройству в городах Казахстана.',
      viewAllOnMap: 'Все проблемы на карте',
      viewDetails: 'Подробнее',
      howTitle: 'Как работает платформа',
      howSubtitle:
        'Три прозрачных шага от фиксации проблемы на улице до контроля результата.',
      step1Title: '01. Изучите карту или загрузите фото',
      step1Desc:
        'Проверьте уже отмеченные участки на карте города или загрузите фотографию — AI автоматически определит категорию, заголовок и описание.',
      step2Title: '02. Проверка дубликатов и координат',
      step2Desc:
        'Алгоритм ищет похожие обращения в радиусе участка, чтобы не дублировать заявки, а жители могут подтвердить проблему одним нажатием.',
      step3Title: '03. Прозрачная история статусов',
      step3Desc:
        'Каждое обращение проходит понятную шкалу от обнаружения до решения с комментариями, датами и фото-отчётами.',
      aboutTitle: 'О проекте QalaFix KZ',
      aboutDesc1:
        'QalaFix KZ — цифровая GIS-платформа гражданского мониторинга инфраструктуры городов Казахстана. Мы объединяем открытую карту, структурированную базу данных и прикладной искусственный интеллект.',
      aboutDesc2:
        'Платформа создана для открытого взаимодействия жителей, аналитиков и городских служб без закрытых очередей и непрозрачных статусов.',
      aboutTransparencyTitle: 'Принцип честных данных',
      aboutTransparencyDesc:
        'Все демонстрационные записи в системе помечены как тестовые и не выдаются за официальные подтверждения городских акиматов или коммунальных предприятий.',
    },
    categories: {
      all: 'Все проблемы',
      roads: 'Дорожное покрытие',
      lighting: 'Освещение',
      sidewalks: 'Тротуары',
      cleanliness: 'Чистота',
      safety: 'Безопасность',
      public_spaces: 'Общественные пространства',
      other: 'Другое',
    },
    statuses: {
      all: 'Все статусы',
      detected: 'Обнаружено',
      under_review: 'На проверке',
      accepted: 'Принято в работу',
      in_progress: 'Устранение',
      resolved: 'Решено',
      rejected: 'Отклонено',
    },
    priorities: {
      low: 'Низкий (предварительная оценка)',
      medium: 'Средний (предварительная оценка)',
      high: 'Высокий (предварительная оценка)',
      critical: 'Критический (предварительная оценка)',
    },
    map: {
      searchPlaceholder: 'Поиск улицы или адреса (напр. Улица Абая, Алматы)',
      searchBtn: 'Найти',
      allCities: 'Все города',
      resetFilters: 'Сбросить фильтры',
      selectAreaBtn: 'Выбрать область на карте',
      areaActive: 'Область 600 м активна',
      heatmapToggle: 'Тепловая карта',
      foundCount: 'Найдено проблем:',
      noIssuesFound: 'По выбранным фильтрам проблемы не найдены.',
      clickMapToFilter: 'Нажмите в любую точку карты, чтобы показать проблемы в радиусе 600 м.',
      areaRadiusLabel: 'Радиус области: 600 м',
    },
    issue: {
      demoWarningTitle: 'Демонстрационная запись',
      demoWarningDesc:
        'Эта карточка и её история статусов являются тестовыми данными для презентации платформы и не отражают официальный статус городских служб.',
      confirmBtn: 'Подтвердить, что проблема существует',
      confirmedBtn: 'Вы подтвердили проблему',
      subscribeBtn: 'Подписаться на обновления',
      subscribedBtn: 'Вы подписаны',
      addInfoBtn: 'Добавить информацию',
      reportSimilarBtn: 'Сообщить о похожей проблеме',
      coordinates: 'Координаты',
      address: 'Адрес',
      createdAt: 'Дата регистрации',
      priority: 'Предварительный приоритет',
      priorityNote: 'Оценка носит информационный характер до проверки модератором.',
      confirmations: 'Подтверждений',
      sourceType: 'Источник',
      sourceDemo: 'Демо-данные',
      sourcePhoto: 'Обращение с фото (AI-ассистент)',
      sourceMap: 'Отметка на карте',
      timelineTitle: 'История изменения статусов',
      commentsTitle: 'Комментарии и уточнения',
      commentPlaceholder: 'Напишите комментарий или уточнение по участку...',
      sendComment: 'Отправить',
      loginToInteract: 'Войдите в аккаунт, чтобы подтверждать, комментировать и подписываться.',
      addInfoPlaceholder: 'Опишите дополнительные детали по состоянию участка...',
      saveInfo: 'Сохранить уточнение',
      noComments: 'Комментариев пока нет.',
    },
    report: {
      modalTitle: 'Сообщить о городской проблеме',
      optionA: 'Вариант A — По фотографии (AI Vision)',
      optionB: 'Вариант B — Точка на карте',
      uploadPhotoLabel: 'Загрузите фотографию проблемы (JPEG, PNG, WebP до 8 МБ)',
      analyzeWithAi: 'Проанализировать фото с помощью AI',
      analyzingAi: 'AI анализирует изображение...',
      aiResultTitle: 'Предварительный результат AI-анализа',
      aiDisclaimerDefault:
        'Предварительная оценка сформирована автоматически и требует проверки.',
      titleLabel: 'Краткий заголовок проблемы',
      categoryLabel: 'Категория',
      priorityLabel: 'Предварительный приоритет',
      cityLabel: 'Город',
      districtLabel: 'Район',
      addressLabel: 'Улица и ориентир',
      descriptionLabel: 'Подробное описание',
      pickOnMapHint: 'Нажмите на карту, чтобы установить точную геометку проблемы',
      searchStreetPlaceholder: 'Найти улицу на карте...',
      duplicateAlertTitle: 'В этой области уже зарегистрированы похожие проблемы',
      duplicateAlertDesc:
        'Проверьте существующие обращения рядом, чтобы не создавать дубликат. Автоматическое объединение отключено.',
      submitBtn: 'Отправить обращение',
      submitting: 'Сохранение...',
      loginRequired: 'Для отправки нового обращения войдите в аккаунт или зарегистрируйтесь.',
      successToast: 'Обращение успешно сохранено и добавлено на карту!',
      photoChecking: 'AI проверяет подлинность фотографии (защита от ИИ-генераций)...',
      photoAuthentic: 'Проверка подлинности пройдена — реальная фотография',
      photoRejectedTitle: 'Фотография отклонена: обнаружена генерация ИИ или ненастоящее фото',
      photoReplaceHint: 'Загрузите реальное фото с камеры, чтобы отправить обращение.',
    },
    analytics: {
      title: 'Аналитика городской инфраструктуры',
      subtitle:
        'Распределение обращений по категориям, районам, динамике и зонам повышенного внимания.',
      demoBanner:
        'Демонстрационные данные — метрики рассчитаны по реальным записям базы данных с учётом тестового датасета Алматы и Казахстана.',
      totalCard: 'Всего проблем',
      resolvedCard: 'Решённые проблемы',
      reviewCard: 'На проверке',
      progressCard: 'В работе',
      byCategoryTitle: 'Распределение по категориям',
      byDistrictTitle: 'Проблемы по районам',
      timelineTitle: 'Динамика регистраций',
      hotspotsTitle: 'Наиболее проблемные зоны',
      recurringTitle: 'Повторяющиеся проблемы по районам',
      aiInsightsTitle: 'AI-аналитика по данным базы',
      generateAiInsights: 'Сформировать AI-выводы',
      assistantTitle: 'AI City Assistant',
      assistantSubtitle:
        'Задайте вопрос о проблемах на улицах, по категориям или статусам — ответы строятся строго по данным базы.',
      assistantPlaceholder: 'Например: Какие проблемы есть на улице Абая?',
      assistantAskBtn: 'Спросить',
      assistantEmpty:
        'Выберите готовый вопрос или введите свой, чтобы получить сводку по базе QalaFix KZ.',
    },
    cabinet: {
      title: 'Личный кабинет жителя',
      subtitle: 'Ваши обращения, подписки на обновления и уведомления о смене статусов.',
      tabMyIssues: 'Мои обращения',
      tabSubscriptions: 'Подписки',
      tabNotifications: 'Уведомления',
      markAllRead: 'Отметить всё прочитанным',
      editBtn: 'Редактировать',
      editOnlyDetected: 'Редактирование доступно только до начала проверки',
      emptyIssues: 'У вас пока нет зарегистрированных обращений.',
      emptySubscriptions: 'Вы ещё не подписаны ни на одну проблему.',
      emptyNotifications: 'Новых уведомлений пока нет.',
    },
    admin: {
      title: 'Панель администратора',
      subtitle:
        'Модерация обращений, проверка фотографий, выявление дубликатов, управление статусами и ролями.',
      tabModeration: 'Модерация обращений',
      tabUsers: 'Пользователи и роли',
      accessDenied: 'Раздел доступен только пользователям с ролью администратора.',
      updateStatus: 'Обновить статус',
      updatePhotoLabel: 'Прикрепить фото обновления (необязательно)',
      adminCommentPlaceholder: 'Официальный комментарий по этапу...',
      saveChanges: 'Сохранить изменения',
      checkDuplicates: 'Проверить дубликаты рядом',
      approveReview: 'Перевести на проверку',
      rejectIssue: 'Отклонить обращение',
    },
    auth: {
      loginTab: 'Вход',
      registerTab: 'Регистрация',
      adminTab: 'Администратор',
      nameLabel: 'Имя и фамилия',
      emailLabel: 'Электронная почта',
      passwordLabel: 'Пароль',
      adminPasscodeLabel: 'Пароль администратора',
      loginBtn: 'Войти в аккаунт',
      registerBtn: 'Создать аккаунт жителя',
      adminClaimTitle: 'Первичная активация администратора',
      adminClaimDesc:
        'Задайте пароль первого администратора для управления статусами и модерации на этой инсталляции.',
      adminClaimBtn: 'Активировать права администратора',
      adminLoginBtn: 'Войти как администратор',
    },
    common: {
      close: 'Закрыть',
      cancel: 'Отмена',
      save: 'Сохранить',
      back: 'Назад',
      loading: 'Загрузка...',
      errorGeneric: 'Произошла ошибка. Попробуйте ещё раз.',
      demoTag: 'Демо',
    },
    forum: {
      title: 'Городской форум жителей',
      subtitle:
        'Открытая площадка для жалоб, обсуждения проблем районов, идей благоустройства и обмена опытом с соседями.',
      newTopicBtn: 'Создать тему',
      searchPlaceholder: 'Поиск по темам, улицам, районам или авторам...',
      allTopics: 'Все темы',
      allDistricts: 'Все районы',
      sortLatest: 'Новые',
      sortPopular: 'Популярные',
      sortDiscussed: 'Обсуждаемые',
      topics: {
        complaint: 'Жалоба',
        discussion: 'Обсуждение',
        proposal: 'Предложение',
        question: 'Вопрос',
      },
      supportBtn: 'Поддержать',
      supportedBtn: 'Поддержано',
      repliesCount: 'ответов',
      linkedIssue: 'Связанная проблема на карте',
      openOnMap: 'Открыть карточку',
      repliesTitle: 'Обсуждение и ответы жителей',
      noReplies: 'Ответов пока нет — станьте первым, кто выскажется.',
      replyPlaceholder: 'Поделитесь своим мнением, опытом или адресом...',
      sendReply: 'Отправить ответ',
      loginToParticipate: 'Войдите в аккаунт, чтобы создавать темы, поддерживать жалобы и оставлять ответы.',
      loginBtn: 'Войти в аккаунт',
      deletePost: 'Удалить тему',
      emptyList: 'По вашему запросу обсуждений не найдено.',
      selectThreadHint: 'Выберите тему слева, чтобы прочитать обсуждение и ответить.',
      modalTitle: 'Новая тема на форуме',
      fieldTopicType: 'Формат сообщения',
      fieldDistrict: 'Район Алматы',
      fieldRelatedIssue: 'Привязать к проблеме на карте (необязательно)',
      noRelatedIssue: 'Без привязки к точке на карте',
      fieldTitle: 'Заголовок темы',
      titlePlaceholder: 'Например: Не работает освещение вдоль двора или на переходе...',
      fieldContent: 'Ваше сообщение или жалоба',
      contentPlaceholder: 'Опишите ситуацию, адрес, сколько времени длится проблема или предложите решение...',
      publishBtn: 'Опубликовать тему',
      publishing: 'Публикация...',
      statsThreads: 'Тем на форуме',
      statsReplies: 'Сообщений',
      statsSupports: 'Поддержек',
      pinnedLabel: 'Закреплено',
      backToList: 'К списку тем',
    },
  },
  kz: {
    brand: 'QalaFix KZ',
    slogan: 'Қалалық мәселелер. Ашық шешімдер.',
    nav: {
      home: 'Басты бет',
      map: 'Мәселелер картасы',
      forum: 'Форум',
      analytics: 'Аналитика',
      howItWorks: 'Қалай жұмыс істейді',
      about: 'Жоба туралы',
      cabinet: 'Менің өтініштерім',
      admin: 'Әкімші панелі',
      report: 'Мәселе туралы хабарлау',
      login: 'Кіру',
      logout: 'Шығу',
    },
    hero: {
      title: 'Қалаңызда не болып жатқанын біліңіз',
      subtitle:
        'Қалалық мәселелерді табыңыз, олардың шешілуін бақылаңыз және Қазақстан қалаларын жақсартуға үлес қосыңыз.',
      openMap: 'Картаны ашу',
      reportIssue: 'Мәселе туралы хабарлау',
      almatyLiveLabel: 'Алматы · Барлық 8 ауданның 3D картасы',
      quickJump: 'Жылдам өту:',
      clickMarkerHint: 'Карточканы ашу үшін маркерді басыңыз',
    },
    stats: {
      total: 'Барлық тіркелген мәселелер',
      inProgress: 'Шешілу барысында',
      resolved: 'Шешілген мәселелер',
      cities: 'Платформадағы қалалар',
      demoBadge: 'Демонстрациялық деректер',
      demoNote:
        'Көрсеткіштер платформаны таныстыруға арналған тест жазбаларын және нақты өтініштерді қамтиды.',
    },
    home: {
      latestTitle: 'Картадағы соңғы өтініштер',
      latestSubtitle:
        'Қазақстан қалаларындағы жол, жарықтандыру, тротуар және абаттандыру бойынша өзекті сигналдар.',
      viewAllOnMap: 'Картадағы барлық мәселелер',
      viewDetails: 'Толығырақ',
      howTitle: 'Платформа қалай жұмыс істейді',
      howSubtitle: 'Мәселені тіркеуден бастап нәтижені бақылауға дейінгі үш ашық қадам.',
      step1Title: '01. Картаны зерттеңіз немесе фото жүктеңіз',
      step1Desc:
        'Қала картасындағы белгіленген учаскелерді тексеріңіз немесе фото жүктеңіз — AI санатты, атауды және сипаттаманы ұсынады.',
      step2Title: '02. Дубликаттар мен координаттарды тексеру',
      step2Desc:
        'Алгоритм маңайдағы ұқсас өтініштерді тексереді, ал тұрғындар мәселені бір басумен растай алады.',
      step3Title: '03. Мәртебелердің ашық тарихы',
      step3Desc:
        'Әр өтініш анықталғаннан бастап шешілгенге дейінгі кезеңдерден өтеді.',
      aboutTitle: 'QalaFix KZ жобасы туралы',
      aboutDesc1:
        'QalaFix KZ — Қазақстан қалаларының инфрақұрылымын азаматтық бақылауға арналған цифрлық GIS-платформа.',
      aboutDesc2:
        'Платформа тұрғындар, сарапшылар және қалалық қызметтер арасындағы ашық диалог үшін жасалған.',
      aboutTransparencyTitle: 'Деректер ашықтығы қағидаты',
      aboutTransparencyDesc:
        'Барлық демонстрациялық жазбалар тест ретінде белгіленген және ресми растау болып саналмайды.',
    },
    categories: {
      all: 'Барлық мәселелер',
      roads: 'Жол жабыны',
      lighting: 'Жарықтандыру',
      sidewalks: 'Тротуарлар',
      cleanliness: 'Тазалық',
      safety: 'Қауіпсіздік',
      public_spaces: 'Қоғамдық кеңістіктер',
      other: 'Басқа',
    },
    statuses: {
      all: 'Барлық мәртебелер',
      detected: 'Анықталды',
      under_review: 'Тексерілуде',
      accepted: 'Жұмысқа қабылданды',
      in_progress: 'Жөндеу үстінде',
      resolved: 'Шешілді',
      rejected: 'Қабылданбады',
    },
    priorities: {
      low: 'Төмен (алдын ала бағалау)',
      medium: 'Орташа (алдын ала бағалау)',
      high: 'Жоғары (алдын ала бағалау)',
      critical: 'Өте шұғыл (алдын ала бағалау)',
    },
    map: {
      searchPlaceholder: 'Көше немесе мекенжай іздеу (мыс. Абай даңғылы, Алматы)',
      searchBtn: 'Іздеу',
      allCities: 'Барлық қалалар',
      resetFilters: 'Сүзгілерді тазалау',
      selectAreaBtn: 'Картадан аймақ таңдау',
      areaActive: '600 м аймақ белсенді',
      heatmapToggle: 'Жылу картасы',
      foundCount: 'Табылған мәселелер:',
      noIssuesFound: 'Таңдалған сүзгілер бойынша мәселелер табылмады.',
      clickMapToFilter: '600 м радиустағы мәселелерді көру үшін картаны басыңыз.',
      areaRadiusLabel: 'Аймақ радиусы: 600 м',
    },
    issue: {
      demoWarningTitle: 'Демонстрациялық жазба',
      demoWarningDesc:
        'Бұл карточка және оның мәртебе тарихы платформаны таныстыруға арналған тест деректері болып табылады.',
      confirmBtn: 'Мәселенің бар екенін растау',
      confirmedBtn: 'Сіз растадыңыз',
      subscribeBtn: 'Жаңартуларға жазылу',
      subscribedBtn: 'Сіз жазылдыңыз',
      addInfoBtn: 'Ақпарат қосу',
      reportSimilarBtn: 'Ұқсас мәселе туралы хабарлау',
      coordinates: 'Координаттар',
      address: 'Мекенжай',
      createdAt: 'Тіркелген күні',
      priority: 'Алдын ала басымдық',
      priorityNote: 'Бағалау модератор тексергенге дейін ақпараттық сипатқа ие.',
      confirmations: 'Растау саны',
      sourceType: 'Дереккөз',
      sourceDemo: 'Демо-деректер',
      sourcePhoto: 'Фото арқылы өтініш (AI)',
      sourceMap: 'Картадағы белгі',
      timelineTitle: 'Мәртебе өзгеру тарихы',
      commentsTitle: 'Пікірлер мен нақтылаулар',
      commentPlaceholder: 'Учаске бойынша пікір жазыңыз...',
      sendComment: 'Жіберу',
      loginToInteract: 'Растау, пікір жазу және жазылу үшін аккаунтқа кіріңіз.',
      addInfoPlaceholder: 'Қосымша мәліметтерді енгізіңіз...',
      saveInfo: 'Сақтау',
      noComments: 'Әзірге пікірлер жоқ.',
    },
    report: {
      modalTitle: 'Қалалық мәселе туралы хабарлау',
      optionA: 'А нұсқасы — Фото арқылы (AI Vision)',
      optionB: 'В нұсқасы — Картадан нүкте таңдау',
      uploadPhotoLabel: 'Мәселенің фотосуретін жүктеңіз (JPEG, PNG, WebP 8 МБ дейін)',
      analyzeWithAi: 'AI көмегімен талдау',
      analyzingAi: 'AI суретті талдап жатыр...',
      aiResultTitle: 'AI талдауының алдын ала нәтижесі',
      aiDisclaimerDefault:
        'Алдын ала бағалау автоматты түрде жасалды және тексеруді қажет етеді.',
      titleLabel: 'Мәселенің қысқаша атауы',
      categoryLabel: 'Санат',
      priorityLabel: 'Алдын ала басымдық',
      cityLabel: 'Қала',
      districtLabel: 'Аудан',
      addressLabel: 'Көше және бағдар',
      descriptionLabel: 'Толық сипаттама',
      pickOnMapHint: 'Нүктені қою үшін картаны басыңыз',
      searchStreetPlaceholder: 'Картадан көшені табу...',
      duplicateAlertTitle: 'Бұл аймақта ұқсас мәселелер тіркелген',
      duplicateAlertDesc:
        'Дубликат жасамау үшін маңайдағы өтініштерді тексеріңіз.',
      submitBtn: 'Өтінішті жіберу',
      submitting: 'Сақталуда...',
      loginRequired: 'Жаңа өтініш жіберу үшін жүйеге кіріңіз.',
      successToast: 'Өтініш сақталып, картаға қосылды!',
      photoChecking: 'AI фотосуреттің түпнұсқалығын тексеруде (ИИ-генерациядан қорғау)...',
      photoAuthentic: 'Түпнұсқалығы расталды — нақты фотосурет',
      photoRejectedTitle: 'Фотосурет қабылданбады: ИИ жасаған немесе жалған сурет анықталды',
      photoReplaceHint: 'Өтініш жіберу үшін нақты камера фотосын жүктеңіз.',
    },
    analytics: {
      title: 'Қалалық инфрақұрылым аналитикасы',
      subtitle: 'Санаттар, аудандар және уақыт динамикасы бойынша деректер.',
      demoBanner:
        'Демонстрациялық деректер — көрсеткіштер дерекқордағы нақты және тест жазбалар негізінде есептелген.',
      totalCard: 'Барлық мәселелер',
      resolvedCard: 'Шешілгендер',
      reviewCard: 'Тексерілуде',
      progressCard: 'Жұмыста',
      byCategoryTitle: 'Санаттар бойынша бөлініс',
      byDistrictTitle: 'Аудандар бойынша мәселелер',
      timelineTitle: 'Тіркелу динамикасы',
      hotspotsTitle: 'Ең проблемалық аймақтар',
      recurringTitle: 'Қайталанатын мәселелер',
      aiInsightsTitle: 'Дерекқор негізіндегі AI-аналитика',
      generateAiInsights: 'AI қорытындысын алу',
      assistantTitle: 'AI City Assistant',
      assistantSubtitle:
        'Көшелер мен санаттар бойынша сұрақ қойыңыз — жауаптар тек дерекқор негізінде беріледі.',
      assistantPlaceholder: 'Мысалы: Абай даңғылында қандай мәселелер бар?',
      assistantAskBtn: 'Сұрау',
      assistantEmpty: 'Дайын сұрақты таңдаңыз немесе өз сұрағыңызды жазыңыз.',
    },
    cabinet: {
      title: 'Тұрғынның жеке кабинеті',
      subtitle: 'Сіздің өтініштеріңіз, жазылымдарыңыз және хабарламаларыңыз.',
      tabMyIssues: 'Менің өтініштерім',
      tabSubscriptions: 'Жазылымдар',
      tabNotifications: 'Хабарламалар',
      markAllRead: 'Барлығын оқылған деп белгілеу',
      editBtn: 'Өңдеу',
      editOnlyDetected: 'Өңдеу тек тексеру басталғанға дейін қолжетімді',
      emptyIssues: 'Сізде әзірге тіркелген өтініштер жоқ.',
      emptySubscriptions: 'Сіз әлі ешбір мәселеге жазылмадыңыз.',
      emptyNotifications: 'Жаңа хабарламалар жоқ.',
    },
    admin: {
      title: 'Әкімші панелі',
      subtitle: 'Өтініштерді модерациялау, мәртебелер мен рөлдерді басқару.',
      tabModeration: 'Өтініштерді модерациялау',
      tabUsers: 'Пайдаланушылар мен рөлдер',
      accessDenied: 'Бұл бөлім тек әкімшілерге арналған.',
      updateStatus: 'Мәртебені жаңарту',
      updatePhotoLabel: 'Жаңарту фотосын тіркеу (міндетті емес)',
      adminCommentPlaceholder: 'Кезең бойынша түсініктеме...',
      saveChanges: 'Өзгерістерді сақтау',
      checkDuplicates: 'Жақын маңдағы дубликаттарды тексеру',
      approveReview: 'Тексеруге жіберу',
      rejectIssue: 'Қабылдамау',
    },
    auth: {
      loginTab: 'Кіру',
      registerTab: 'Тіркелу',
      adminTab: 'Әкімші',
      nameLabel: 'Аты-жөні',
      emailLabel: 'Электрондық пошта',
      passwordLabel: 'Құпиясөз',
      adminPasscodeLabel: 'Әкімші құпиясөзі',
      loginBtn: 'Аккаунтқа кіру',
      registerBtn: 'Тіркелу',
      adminClaimTitle: 'Алғашқы әкімшіні белсендіру',
      adminClaimDesc: 'Модерация үшін бірінші әкімші құпиясөзін орнатыңыз.',
      adminClaimBtn: 'Әкімші құқығын алу',
      adminLoginBtn: 'Әкімші ретінде кіру',
    },
    common: {
      close: 'Жабу',
      cancel: 'Болдырмау',
      save: 'Сақтау',
      back: 'Артқа',
      loading: 'Жүктелуде...',
      errorGeneric: 'Қате орын алды. Қайталап көріңіз.',
      demoTag: 'Демо',
    },
    forum: {
      title: 'Тұрғындардың қалалық форумы',
      subtitle:
        'Аудан мәселелеріне шағымдану, пікір алмасу, абаттандыру ұсыныстары және көршілермен талқылау алаңы.',
      newTopicBtn: 'Тақырып ашу',
      searchPlaceholder: 'Тақырып, көше, аудан немесе автор бойынша іздеу...',
      allTopics: 'Барлық тақырып',
      allDistricts: 'Барлық аудандар',
      sortLatest: 'Жаңа',
      sortPopular: 'Танымал',
      sortDiscussed: 'Көп талқыланған',
      topics: {
        complaint: 'Шағым',
        discussion: 'Талқылау',
        proposal: 'Ұсыныс',
        question: 'Сұрақ',
      },
      supportBtn: 'Қолдау',
      supportedBtn: 'Қолдалды',
      repliesCount: 'жауап',
      linkedIssue: 'Картадағы байланысты мәселе',
      openOnMap: 'Карточканы ашу',
      repliesTitle: 'Тұрғындардың пікірлері мен жауаптары',
      noReplies: 'Әзірге жауап жоқ — алғашқы пікірді қалдырыңыз.',
      replyPlaceholder: 'Өз ойыңызбен немесе тәжірибеңізбен бөлісіңіз...',
      sendReply: 'Жауап жіберу',
      loginToParticipate: 'Тақырып ашу, қолдау және жауап беру үшін аккаунтқа кіріңіз.',
      loginBtn: 'Кіру',
      deletePost: 'Тақырыпты жою',
      emptyList: 'Сұраныс бойынша талқылаулар табылмады.',
      selectThreadHint: 'Талқылауды оқу және жауап беру үшін сол жақтан тақырыпты таңдаңыз.',
      modalTitle: 'Форумдағы жаңа тақырып',
      fieldTopicType: 'Хабарлама түрі',
      fieldDistrict: 'Алматы ауданы',
      fieldRelatedIssue: 'Картадағы мәселеге байланыстыру (міндетті емес)',
      noRelatedIssue: 'Карта нүктесіне байланыссыз',
      fieldTitle: 'Тақырып атауы',
      titlePlaceholder: 'Мысалы: Аулада немесе өткелде жарық жанбайды...',
      fieldContent: 'Сіздің хабарламаңыз немесе шағымыңыз',
      contentPlaceholder: 'Жағдайды, мекенжайды және ұсынысыңызды толық жазыңыз...',
      publishBtn: 'Жариялау',
      publishing: 'Жариялануда...',
      statsThreads: 'Тақырыптар',
      statsReplies: 'Жауаптар',
      statsSupports: 'Қолдаулар',
      pinnedLabel: 'Бекітілген',
      backToList: 'Тізімге оралу',
    },
  },
  en: {
    brand: 'QalaFix KZ',
    slogan: 'Urban issues. Transparent solutions.',
    nav: {
      home: 'Home',
      map: 'Issue Map',
      forum: 'Forum',
      analytics: 'Analytics',
      howItWorks: 'How It Works',
      about: 'About',
      cabinet: 'My Reports',
      admin: 'Admin Panel',
      report: 'Report Issue',
      login: 'Sign In',
      logout: 'Sign Out',
    },
    hero: {
      title: 'Discover what is happening in your city',
      subtitle:
        'Explore urban infrastructure issues, track transparent resolutions, and help improve cities across Kazakhstan.',
      openMap: 'Open Map',
      reportIssue: 'Report Issue',
      almatyLiveLabel: 'Almaty · 3D Urban Issues Map (All 8 Districts)',
      quickJump: 'Quick jump:',
      clickMarkerHint: 'Click any marker to inspect issue details',
    },
    stats: {
      total: 'Total Registered Issues',
      inProgress: 'In Progress',
      resolved: 'Resolved Issues',
      cities: 'Cities Covered',
      demoBadge: 'Demonstration Data',
      demoNote:
        'Metrics combine clearly marked demonstration records with real resident submissions.',
    },
    home: {
      latestTitle: 'Recent Urban Reports',
      latestSubtitle:
        'Latest infrastructure reports across roads, lighting, sidewalks, and sanitation in Kazakhstan.',
      viewAllOnMap: 'Explore All on Map',
      viewDetails: 'View Details',
      howTitle: 'How It Works',
      howSubtitle: 'Three transparent steps from street detection to verified completion.',
      step1Title: '01. Explore the map or upload a photo',
      step1Desc:
        'Browse existing reports in your district or upload a photo for Gemini Vision to classify and draft a structured description.',
      step2Title: '02. Duplicate & coordinate check',
      step2Desc:
        'Proximity matching highlights nearby reports to prevent duplicates, while residents can confirm existing issues in one click.',
      step3Title: '03. Transparent status timeline',
      step3Desc:
        'Every report tracks clear stages from detection to resolution with timestamps, comments, and update photos.',
      aboutTitle: 'About QalaFix KZ',
      aboutDesc1:
        'QalaFix KZ is a Smart City civic GIS platform built for urban transparency across Kazakhstan, uniting interactive maps, relational tracking, and grounded AI tools.',
      aboutDesc2:
        'Residents, analysts, and moderators collaborate in one open workflow without opaque queues.',
      aboutTransparencyTitle: 'Data Integrity Commitment',
      aboutTransparencyDesc:
        'All seeded demonstration records are explicitly flagged as test data and never presented as official municipal confirmations.',
    },
    categories: {
      all: 'All Issues',
      roads: 'Road Surface',
      lighting: 'Street Lighting',
      sidewalks: 'Sidewalks',
      cleanliness: 'Cleanliness',
      safety: 'Safety',
      public_spaces: 'Public Spaces',
      other: 'Other',
    },
    statuses: {
      all: 'All Statuses',
      detected: 'Detected',
      under_review: 'Under Review',
      accepted: 'Accepted',
      in_progress: 'In Progress',
      resolved: 'Resolved',
      rejected: 'Rejected',
    },
    priorities: {
      low: 'Low (preliminary)',
      medium: 'Medium (preliminary)',
      high: 'High (preliminary)',
      critical: 'Critical (preliminary)',
    },
    map: {
      searchPlaceholder: 'Search street or address (e.g. Abay Ave, Almaty)',
      searchBtn: 'Search',
      allCities: 'All Cities',
      resetFilters: 'Reset Filters',
      selectAreaBtn: 'Select Map Area',
      areaActive: '600m area filter active',
      heatmapToggle: 'Heatmap',
      foundCount: 'Issues found:',
      noIssuesFound: 'No issues match the selected filters.',
      clickMapToFilter: 'Click anywhere on the map to filter issues within 600 meters.',
      areaRadiusLabel: 'Area radius: 600m',
    },
    issue: {
      demoWarningTitle: 'Demonstration Record',
      demoWarningDesc:
        'This entry and its status timeline are demonstration data for hackathon showcase purposes and do not represent official municipal status.',
      confirmBtn: 'Confirm issue exists',
      confirmedBtn: 'Confirmed by you',
      subscribeBtn: 'Subscribe to updates',
      subscribedBtn: 'Subscribed',
      addInfoBtn: 'Add information',
      reportSimilarBtn: 'Report similar issue',
      coordinates: 'Coordinates',
      address: 'Address',
      createdAt: 'Registered',
      priority: 'Preliminary Priority',
      priorityNote: 'Informational estimate prior to moderator review.',
      confirmations: 'Confirmations',
      sourceType: 'Source',
      sourceDemo: 'Demo dataset',
      sourcePhoto: 'Photo report (AI assisted)',
      sourceMap: 'Map pin report',
      timelineTitle: 'Status History Timeline',
      commentsTitle: 'Comments & Updates',
      commentPlaceholder: 'Add a comment or location update...',
      sendComment: 'Post',
      loginToInteract: 'Sign in to confirm, comment, or subscribe to updates.',
      addInfoPlaceholder: 'Describe additional details about this location...',
      saveInfo: 'Save Update',
      noComments: 'No comments yet.',
    },
    report: {
      modalTitle: 'Report an Urban Issue',
      optionA: 'Option A — Upload Photo (AI Vision)',
      optionB: 'Option B — Pick Location on Map',
      uploadPhotoLabel: 'Upload issue photograph (JPEG, PNG, WebP up to 8 MB)',
      analyzeWithAi: 'Analyze Photo with AI',
      analyzingAi: 'AI is analyzing photo...',
      aiResultTitle: 'Preliminary AI Vision Analysis',
      aiDisclaimerDefault:
        'Preliminary AI assessment requiring human verification.',
      titleLabel: 'Issue Title',
      categoryLabel: 'Category',
      priorityLabel: 'Preliminary Priority',
      cityLabel: 'City',
      districtLabel: 'District',
      addressLabel: 'Street & Landmark',
      descriptionLabel: 'Detailed Description',
      pickOnMapHint: 'Click on the map to set the exact issue coordinates',
      searchStreetPlaceholder: 'Search street on map...',
      duplicateAlertTitle: 'Similar issues already registered in this area',
      duplicateAlertDesc:
        'Review nearby reports below before submitting. Automatic merging is disabled.',
      submitBtn: 'Submit Report',
      submitting: 'Saving...',
      loginRequired: 'Please sign in or create an account to submit a report.',
      successToast: 'Issue successfully saved and added to the map!',
      photoChecking: 'AI is verifying photo authenticity (anti-AI-fake guard)...',
      photoAuthentic: 'Authenticity verified — real camera photograph',
      photoRejectedTitle: 'Photo rejected: AI-generated or synthetic image detected',
      photoReplaceHint: 'Please upload a genuine camera photo to submit your report.',
    },
    analytics: {
      title: 'Urban Infrastructure Analytics',
      subtitle: 'Distribution by categories, districts, trends, and problem hotspots.',
      demoBanner:
        'Demonstration Data — metrics are computed strictly from database records including the Almaty/Kazakhstan showcase dataset.',
      totalCard: 'Total Issues',
      resolvedCard: 'Resolved',
      reviewCard: 'Under Review',
      progressCard: 'In Progress',
      byCategoryTitle: 'Distribution by Category',
      byDistrictTitle: 'Issues by District',
      timelineTitle: 'Registration Dynamics',
      hotspotsTitle: 'Top Problematic Zones',
      recurringTitle: 'Recurring District Patterns',
      aiInsightsTitle: 'AI Database Insights',
      generateAiInsights: 'Generate AI Insights',
      assistantTitle: 'AI City Assistant',
      assistantSubtitle:
        'Ask questions about streets, categories, or statuses — answers are grounded strictly in database records.',
      assistantPlaceholder: 'e.g. What issues exist on Abay street?',
      assistantAskBtn: 'Ask',
      assistantEmpty: 'Select a sample prompt or type your question to query QalaFix KZ.',
    },
    cabinet: {
      title: 'Resident Cabinet',
      subtitle: 'Your submitted issues, subscriptions, and status notifications.',
      tabMyIssues: 'My Reports',
      tabSubscriptions: 'Subscriptions',
      tabNotifications: 'Notifications',
      markAllRead: 'Mark all as read',
      editBtn: 'Edit',
      editOnlyDetected: 'Editing is available only before review starts',
      emptyIssues: 'You have not submitted any issues yet.',
      emptySubscriptions: 'You are not subscribed to any issues yet.',
      emptyNotifications: 'No notifications yet.',
    },
    admin: {
      title: 'Admin Console',
      subtitle: 'Moderate submissions, inspect photos, verify duplicates, and manage statuses & roles.',
      tabModeration: 'Issue Moderation',
      tabUsers: 'Users & Roles',
      accessDenied: 'Admin role is required to access this workspace.',
      updateStatus: 'Update Status',
      updatePhotoLabel: 'Attach update photo (optional)',
      adminCommentPlaceholder: 'Moderator status note...',
      saveChanges: 'Save Changes',
      checkDuplicates: 'Check nearby duplicates',
      approveReview: 'Move to Review',
      rejectIssue: 'Reject Issue',
    },
    auth: {
      loginTab: 'Sign In',
      registerTab: 'Register',
      adminTab: 'Admin',
      nameLabel: 'Full Name',
      emailLabel: 'Email',
      passwordLabel: 'Password',
      adminPasscodeLabel: 'Admin Passcode',
      loginBtn: 'Sign In',
      registerBtn: 'Create Resident Account',
      adminClaimTitle: 'First-Run Admin Setup',
      adminClaimDesc:
        'Set the initial administrator passcode to unlock moderation and status management.',
      adminClaimBtn: 'Claim Admin Access',
      adminLoginBtn: 'Sign In as Admin',
    },
    common: {
      close: 'Close',
      cancel: 'Cancel',
      save: 'Save',
      back: 'Back',
      loading: 'Loading...',
      errorGeneric: 'An error occurred. Please try again.',
      demoTag: 'Demo',
    },
    forum: {
      title: 'Resident Community Forum',
      subtitle:
        'Open space for neighborhood complaints, civic discussions, improvement ideas, and sharing experiences across Almaty.',
      newTopicBtn: 'New Topic',
      searchPlaceholder: 'Search topics, streets, districts, or authors...',
      allTopics: 'All Topics',
      allDistricts: 'All Districts',
      sortLatest: 'Latest',
      sortPopular: 'Most Supported',
      sortDiscussed: 'Most Discussed',
      topics: {
        complaint: 'Complaint',
        discussion: 'Discussion',
        proposal: 'Proposal',
        question: 'Question',
      },
      supportBtn: 'Support',
      supportedBtn: 'Supported',
      repliesCount: 'replies',
      linkedIssue: 'Linked Map Issue',
      openOnMap: 'Open Issue',
      repliesTitle: 'Community Replies',
      noReplies: 'No replies yet — be the first to share your thoughts.',
      replyPlaceholder: 'Share your thoughts, local observations, or advice...',
      sendReply: 'Post Reply',
      loginToParticipate: 'Sign in to start topics, support complaints, and reply to neighbors.',
      loginBtn: 'Sign In',
      deletePost: 'Delete Topic',
      emptyList: 'No forum topics match your current filter.',
      selectThreadHint: 'Select a topic on the left to read the thread and join the discussion.',
      modalTitle: 'Start a New Forum Topic',
      fieldTopicType: 'Topic Format',
      fieldDistrict: 'Almaty District',
      fieldRelatedIssue: 'Link to an existing map issue (optional)',
      noRelatedIssue: 'No linked map issue',
      fieldTitle: 'Topic Title',
      titlePlaceholder: 'e.g. Streetlights out along Orbita courtyard path...',
      fieldContent: 'Message or Complaint',
      contentPlaceholder: 'Describe what is happening, exact location, and your thoughts...',
      publishBtn: 'Publish Topic',
      publishing: 'Publishing...',
      statsThreads: 'Topics',
      statsReplies: 'Replies',
      statsSupports: 'Supports',
      pinnedLabel: 'Pinned',
      backToList: 'Back to topics',
    },
  },
};
