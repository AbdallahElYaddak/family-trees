// Every word the page shows. To add a language, add a block here and a way to choose it.
const WORDS = {
  ar: {
    dir: 'rtl',
    olive: 'شجرة', diagram: 'مخطط', theme: 'شكل العرض',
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
    siblings: 'الإخوة والأخوات', half: 'إخوة من أحد الوالدين', about: 'نبذة', photos: 'الصور', photoOf: name => `صورة ${name}`
  }
};
export const lang = 'ar';
export const t = WORDS[lang];
