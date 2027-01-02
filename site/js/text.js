// Every word the page shows. To add a language, add a block here and a way to choose it.
const WORDS = {
  ar: {
    dir: 'rtl',
    olive: 'شجرة', diagram: 'مخطط', theme: 'شكل العرض', couples: 'الأزواج في المخطط', alone: 'الذرية فقط', withSpouses: 'مع الأزواج',
    search: 'بحث بالاسم أو الرقم', nothing: 'لا توجد نتيجة',
    zoomIn: 'تكبير', zoomOut: 'تصغير', fit: 'عرض الكل', up: 'فرع الأب', top: 'أصل الشجرة',
    hideNumbers: 'إخفاء الأرقام', showNumbers: 'إظهار الأرقام', pdf: 'حفظ PDF', print: 'طباعة',
    hint: 'اضغط على أي اسم لاختياره.', profile: 'الملف الشخصي', branch: 'شجرة هذا الفرع',
    fold: 'طي الفرع', unfold: n => `فتح الفرع (${n})`, showInTree: 'عرض في الشجرة', close: 'إغلاق',
    familyTree: name => `شجرة عائلة ${name}`, people: n => `عدد الأفراد: ${n}`,
    drawing: 'جارٍ رسم الشجرة…', making: 'جارٍ إنشاء ملف PDF…', saved: 'بدأ تنزيل الملف', pdfFailed: 'تعذر إنشاء ملف PDF على هذا الجهاز',
    oliveFailed: 'تعذر تحميل رسومات الشجرة، فعُرض المخطط بدلًا منها',
    loadFailed: 'تعذر فتح بيانات الشجرة', dataFailed: id => `في بيانات الشجرة خطأ عند الشخص رقم ${id}`,
    son: 'بن', daughter: 'بنت', unsure: 'اسم غير مؤكد',
    born: 'الميلاد', died: 'الوفاة', place: 'المكان', work: 'العمل', number: 'الرقم',
    parents: 'الوالدان', father: 'الأب', mother: 'الأم',
    wife: 'الزوجة', husband: 'الزوج', married: 'الزواج', children: 'الأبناء', noChildren: 'لا أبناء مسجلون', otherUnknown: { m: 'أبناء لم تُسجل أمهم', f: 'أبناء لم يُسجل أبوهم' },
    siblings: 'الإخوة والأخوات', half: 'إخوة من أحد الوالدين', about: 'نبذة', photos: 'الصور', photoOf: name => `صورة ${name}`,

    private: 'شجرة عائلة خاصة', privateNote: 'هذه الشجرة للمدعوين فقط. ادخل بحساب Google الذي دُعيت به.', badLink: 'رابط الشجرة غير صحيح. اطلب من المشرف إرساله مرة أخرى.',
    signIn: 'دخول', signOut: 'خروج', again: 'إعادة المحاولة', opening: 'جارٍ فتح الشجرة…', refresh: 'تحديث', refreshing: 'جارٍ التحديث…', refreshed: 'الشجرة محدّثة',
    savedCopy: when => `نسخة محفوظة على هذا الجهاز منذ ${whole(when)}.`, signInToRefresh: 'ادخل بحسابك لتحديثها.',
    notInvited: email => `الحساب ${whole(email)} ليس من المدعوين إلى هذه الشجرة. اطلب من المشرف دعوته، أو ادخل بحساب آخر.`,
    edit: 'تعديل', add: 'إضافة قريب', remove: 'حذف', suggestEdit: 'اقتراح تعديل', suggestAdd: 'اقتراح إضافة قريب', sendSuggestion: 'إرسال الاقتراح',
    suggestNote: 'يصل اقتراحك إلى المشرف، ولا يتغير شيء في الشجرة قبل موافقته.', removeNote: 'سيُحذف هذا الشخص من الشجرة مع زواجه إن كان مسجلًا. يمكن التراجع عن ذلك من السجل.',
    editMarriage: 'تعديل الزواج', removeMarriage: 'حذف الزواج', and: 'و', removeMarriageNote: 'سيُحذف تسجيل هذا الزواج، ويبقى الشخصان في الشجرة. يمكن التراجع عن ذلك من السجل.',
    save: 'حفظ', cancel: 'إلغاء', clear: 'مسح', wait: 'لحظة…', loading: 'جارٍ التحميل…', savedChange: 'تم الحفظ', suggested: 'أُرسل اقتراحك، وينتظر موافقة المشرف',
    choose: 'اختر', man: 'ذكر', woman: 'أنثى', yes: 'نعم', empty: 'فارغ', nobody: 'غير مسجل', notRecorded: 'غير مسجل',
    relation: 'صلة القرابة', sonOf: 'ابن', daughterOf: 'ابنة', spouse: 'زوج أو زوجة', parent: 'أب أو أم', who: 'الشخص', newPerson: 'شخص جديد', oldPerson: 'شخص موجود في الشجرة',
    addPhoto: 'إضافة صورة', changePhoto: 'تغيير الصورة', suggestPhoto: 'اقتراح صورة', choosePhoto: 'اختر صورة', removePhoto: 'إزالة الصورة', showPhoto: 'عرض الصورة', zoom: 'التكبير',
    cropNote: 'اسحب الصورة لتحريكها، واستخدم المؤشر لتكبيرها. يُحفظ ما داخل المربع فقط.',
    manage: 'إدارة', suggestions: 'الاقتراحات', members: 'الأعضاء', history: 'السجل', noSuggestions: 'لا توجد اقتراحات تنتظر موافقتك', noHistory: 'لا توجد تغييرات بعد',
    adding: 'إضافة', approve: 'موافقة', decline: 'رفض', approved: 'أُضيف الاقتراح إلى الشجرة', declined: 'رُفض الاقتراح', newerValue: 'تغيرت هذه البيانات قبل موافقتك، فلم يُحفظ شيء. القيم الظاهرة الآن هي الأحدث.',
    email: 'البريد الإلكتروني', role: 'الدور', roles: { admin: 'مشرف', member: 'عضو' }, invite: 'دعوة', saveRole: 'حفظ الدور', removeMember: 'إزالة', sure: 'تأكيد الإزالة',
    inviteNote: 'لا تُرسل الدعوة رسالة. أرسل هذا الرابط بنفسك، ولن يفتح الشجرة إلا لمن أضفته هنا:', copyLink: 'نسخ الرابط', copied: 'نُسخ الرابط', copyByHand: 'تعذر النسخ، فانسخ الرابط المحدد بنفسك',
    undo: 'تراجع عن هذا التغيير', undoDone: 'تم التراجع', undoneBy: n => `تم التراجع عنه في التغيير ${n}`,
    newerChange: n => `لا يمكن التراجع عن هذا التغيير الآن، لأن البيانات نفسها تغيرت بعده ${n === 'sheet' ? 'في الورقة مباشرة.' : `في التغيير ${n}. تراجع عن التغييرات الأحدث أولًا.`}`,
    outdated: () => `برنامج هذه الشجرة أقدم من الموقع. حدّث ${whole('Code.gs')} ثم انشره بإصدار جديد (${whole('New version')}).`, suggestedBy: email => `اقتراح من ${whole(email)}`, marriage: 'زواج', firstAncestor: 'الجد الأكبر للشجرة',
    changes: { add: 'إضافة', edit: 'تعديل', delete: 'حذف', marriage: 'تعديل زواج', unmarry: 'حذف زواج', member: 'الأعضاء', undo: 'تراجع عن التغيير', suggestion: 'موافقة على اقتراح' },
    field: { name: 'الاسم الأول', surname: 'اسم العائلة إن كان مختلفًا', gender: 'الجنس', born: 'الميلاد (م)', bornHijri: 'الميلاد (هـ)', died: 'الوفاة (م)', diedHijri: 'الوفاة (هـ)', place: 'المكان', work: 'العمل', bio: 'نبذة', unsure: 'اسم غير مؤكد', hint: 'ملاحظة على الاسم', photo: 'الصورة',
      father: 'الأب', mother: 'الأم', husband: 'الزوج', wife: 'الزوجة', from: 'سنة الزواج (م)', fromHijri: 'سنة الزواج (هـ)', to: 'نهاية الزواج (م)', toHijri: 'نهاية الزواج (هـ)', note: 'ملاحظة', other: 'الوالد الآخر', existing: 'الشخص', role: 'الدور', value: 'القيمة' },
    date: { born: 'الميلاد', died: 'الوفاة', from: 'سنة الزواج', to: 'نهاية الزواج' }, calendar: 'التقويم', calendars: { g: { sign: 'م', name: 'ميلادي' }, h: { sign: 'هـ', name: 'هجري' } },
    roughly: date => `${date} تقريبًا`, original: date => `الأصل: ${date}`, hijri: 'صحح السنوات، واكتب السنة الهجرية في خانة «هـ».',
    /* Why something was refused, in words. nameOf: a person's name from their number. */
    refused: (e, nameOf) => ({
      offline: 'تعذر الاتصال. تحقق من الإنترنت ثم أعد المحاولة.', no_answer: 'انقطع الاتصال قبل وصول الرد. اضغط «تحديث» لترى هل تم التغيير قبل أن تعيده.',
      google_blocked: 'تعذر تحميل زر الدخول من Google. قد يكون في المتصفح ما يمنعه.', not_set_up: 'لم يكتمل ربط هذه الشجرة بالموقع بعد. على المشرف إكمال الخطوات في ورقته.',
      not_allowed: 'لا تسمح صلاحيتك بذلك.', bad_sign_in: 'لم يُقبل الدخول. ادخل مرة أخرى.', sign_in_expired: 'انتهت مدة الدخول. ادخل مرة أخرى.', sign_in_for_another_tree: 'هذا الدخول لشجرة أخرى. ادخل مرة أخرى.',
      busy: 'الشجرة مشغولة بتغيير آخر. أعد المحاولة بعد لحظات.', changed_meanwhile: 'تغيرت هذه البيانات بعد أن فتحتها، فلم يُحفظ شيء. اضغط «تحديث» وراجعها ثم أعد المحاولة.',
      bad_photo: 'تعذر حفظ هذه الصورة. اختر صورة أخرى.', photo_unreadable: 'تعذر فتح هذا الملف. اختر صورة بصيغة JPG أو PNG.', choose_photo: 'اختر صورة أولًا.', no_photo: 'هذه الصورة لم تعد محفوظة.',
      nothing_to_change: 'لم يتغير شيء.', choose_person: 'اختر الشخص أولًا.', name_needed: 'الاسم الأول مطلوب.', gender_needed: 'حدد الجنس أولًا' + (e.person ? `: ${nameOf(e.person)}` : '') + '.', too_long: 'النص أطول من المسموح.',
      no_such_person: 'هذا الشخص لم يعد في الشجرة.', no_such_father: 'الأب المحدد غير صحيح: يجب أن يكون رجلًا موجودًا في الشجرة.', no_such_mother: 'الأم المحددة غير صحيحة: يجب أن تكون امرأة موجودة في الشجرة.',
      parent_loop: 'لا يصح ذلك: سيصبح شخص جدًا لنفسه.', has_children: 'لا يمكن الحذف: له أبناء في الشجرة.', is_root: 'لا يمكن حذف الجد الأكبر للشجرة.', has_parent: 'هذا الوالد مسجل من قبل.',
      already_married: 'هذا الزواج مسجل من قبل.', bad_marriage: 'هذا الزواج غير صحيح.', no_such_marriage: 'هذا الزواج لم يعد مسجلًا.', marriage_has_children: 'لا يمكن حذف الزواج: لهما أبناء في الشجرة. صحح والدي الأبناء أولًا.', too_many: 'لديك 50 اقتراحًا تنتظر الموافقة. انتظر مراجعتها أولًا.', not_waiting: 'عولج هذا من قبل.',
      lived_too_long: `العمر بحسب هذه السنوات أكثر من ${years(e.limit)}${e.person && nameOf ? ` (${nameOf(e.person)})` : ''}. ${t.hijri}`, married_too_young: `عمر أحد الزوجين عند الزواج أقل من ${years(e.limit)}. ${t.hijri}`,
      parent_too_young: `عمر أحد الوالدين عند ميلاد الابن أو الابنة أقل من ${years(e.limit)}. ${t.hijri}`, mother_too_old: `عمر الأم عند ميلاد الابن أو الابنة أكثر من ${years(e.limit)}. ${t.hijri}`,
      died_before_born: `سنة الوفاة قبل سنة الميلاد. ${t.hijri}`, married_before_born: `سنة الزواج قبل ميلاد أحد الزوجين. ${t.hijri}`, married_after_died: `سنة الزواج أو نهايته بعد وفاة أحد الزوجين. ${t.hijri}`,
      marriage_ends_first: `نهاية الزواج قبل بدايته. ${t.hijri}`, born_before_parent: `سنة ميلاد الابن أو الابنة ليست بعد ميلاد الوالدين. ${t.hijri}`, born_after_mother: `سنة ميلاد الابن أو الابنة بعد وفاة الأم. ${t.hijri}`,
      born_after_father: `سنة ميلاد الابن أو الابنة بعد وفاة الأب بأكثر من سنة. ${t.hijri}`, year_in_future: `هذه السنة لم تأتِ بعد. ${t.hijri}`,
      spouse_died_young: `بحسب هذه السنوات توفي أحد الزوجين قبل أن يبلغ ${years(e.limit)}، وهو أقل عمر للزواج. ${t.hijri}`, spouses_apart: `بحسب هذه السنوات توفي أحد الزوجين ${e.limit ? `قبل أن يبلغ الآخر ${years(e.limit)}، وهو أقل عمر للزواج` : 'قبل ميلاد الآخر'}. ${t.hijri}`,
      parent_died_young: `بحسب هذه السنوات توفي أحد الوالدين قبل أن يبلغ ${years(e.limit)}، وهو أقل عمر للإنجاب. ${t.hijri}`, parents_apart: `بحسب هذه السنوات توفي أحد الوالدين ${e.limit ? `قبل أن يبلغ الآخر ${years(e.limit)}، وهو أقل عمر للإنجاب` : 'قبل ميلاد الآخر'}. ${t.hijri}`,
      generations_close: `المدة بين الأجيال بحسب هذه السنوات أقصر من الممكن${e.limit ? `: أقل عمر للإنجاب ${years(e.limit)} في كل جيل` : ''}. ${t.hijri}`, generations_far: `المدة بين الأجيال بحسب هذه السنوات أطول من الممكن. قد يكون بينهما جيل غير مسجل. ${t.hijri}`,
      calendars_differ: 'التاريخ الميلادي والتاريخ الهجري لا يتفقان. صحح أحدهما، أو اترك خانة منهما فارغة.', wrong_calendar: 'اكتب السنة الهجرية في خانة «هـ»، والسنة الميلادية في خانة «م».',
      wrong_columns: `أعمدة الصفحة ${e.limit} في ورقة المشرف ليست كما يتوقعها الموقع، فلم يُقرأ منها شيء. على المشرف إعادة عناوين الأعمدة وترتيبها كما كانت.`,
      duplicate_id: `في الورقة شخصان بالرقم نفسه: ${e.person}. على المشرف تصحيح أحدهما في الورقة.`,
      last_admin: 'يجب أن يبقى للشجرة مشرف واحد على الأقل.', bad_email: 'البريد الإلكتروني غير صحيح.' })[e.code] || 'حدث خطأ، ولم يُنفذ الطلب.'
  }
};
/** A number of years in words: 10 سنوات, 120 سنة. */
export const years = n => n === 1 ? 'سنة' : n === 2 ? 'سنتين' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'سنوات' : 'سنة'}`;
/** Keeps an email or a date in one piece inside Arabic text. */
export const whole = s => `\u2068${s}\u2069`;
export const lang = 'ar';
export const t = WORDS[lang];
