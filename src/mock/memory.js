/**
 * 原型期假数据。
 * 明确边界：这里的数据只为验证视觉与交互，接入真接口后整个文件删掉，
 * 不要把"假数据"顺手带进业务代码（否则上线后时间线永远是这三张图）。
 */
export const memoryCards = [
  {
    id: 1,
    year: 2022,
    date: '10月12日',
    city: '深圳 · 蛇口',
    url: 'https://picsum.photos/seed/pr-a1/900/1200',
    line: '那天风很大，你在这儿站了很久。'
  },
  {
    id: 2,
    year: 2022,
    date: '10月12日',
    city: '深圳 · 海边',
    url: 'https://picsum.photos/seed/pr-b2/900/1200',
    line: '你说要拍一张"以后能想起来"的照片。'
  },
  {
    id: 3,
    year: 2019,
    date: '10月12日',
    city: '广州 · 天河',
    url: 'https://picsum.photos/seed/pr-c3/900/1200',
    line: '那年的秋天来得比今年早。'
  }
]

export const memoryThumbs = [
  'https://picsum.photos/seed/m1/300/400',
  'https://picsum.photos/seed/m2/300/400',
  'https://picsum.photos/seed/m3/300/400',
  'https://picsum.photos/seed/m4/300/400',
  'https://picsum.photos/seed/m5/300/400'
]

export const timelineGroups = [
  {
    year: '2024',
    items: [
      { url: 'https://picsum.photos/seed/t1/600/900', span: 'tall' },
      { url: 'https://picsum.photos/seed/t2/600/600', span: '' },
      { url: 'https://picsum.photos/seed/t3/600/600', span: '' },
      { url: 'https://picsum.photos/seed/t4/900/600', span: 'wide' },
      { url: 'https://picsum.photos/seed/t5/600/600', span: '' },
      { url: 'https://picsum.photos/seed/t6/600/900', span: 'tall' },
      { url: 'https://picsum.photos/seed/t16/600/600', span: '' }
    ]
  },
  {
    year: '2022',
    items: [
      { url: 'https://picsum.photos/seed/t7/600/600', span: '' },
      { url: 'https://picsum.photos/seed/t8/900/600', span: 'wide' },
      { url: 'https://picsum.photos/seed/t9/600/900', span: 'tall' },
      { url: 'https://picsum.photos/seed/t10/600/600', span: '' },
      { url: 'https://picsum.photos/seed/t11/600/600', span: '' },
      { url: 'https://picsum.photos/seed/t12/600/600', span: '' },
      { url: 'https://picsum.photos/seed/t17/600/600', span: '' }
    ]
  },
  {
    year: '2019',
    items: [
      { url: 'https://picsum.photos/seed/t13/900/600', span: 'wide' },
      { url: 'https://picsum.photos/seed/t14/600/600', span: '' },
      { url: 'https://picsum.photos/seed/t15/600/900', span: 'tall' },
      { url: 'https://picsum.photos/seed/t18/600/600', span: '' },
      { url: 'https://picsum.photos/seed/t19/600/600', span: '' }
    ]
  }
]
