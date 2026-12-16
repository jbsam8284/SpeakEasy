/* SpeakEasy ready-made practice scripts. All written for SpeakEasy; the people, companies and news in them are invented.
   In a script, a line starting with # is a heading and [text in square brackets] is a cue: both are shown but not read. */
(function (root) {
  'use strict';

  var TEMPLATES = [
    {
      id: 'interview', mark: '?', title: 'Job interview answers',
      blurb: 'Three common questions, answered calmly at a conversational pace.',
      wpm: 140, sec: 110, longPause: 1.5,
      guide: 'Interviewers listen for calm, clear answers. Aim for about 140 words a minute, pause at the end of each point, and let your voice rise and fall so you sound interested. The cues mark where the interviewer would speak.',
      script: [
        '# Tell me about yourself.',
        'I am a final year B.Com student with a strong interest in finance and data. Over the last two years, I have handled the accounts of our college cooperative store, which taught me to be careful with numbers and honest with people. Last summer, I interned with a small export firm, where I built a spreadsheet that tracked late payments. It helped the team recover most of the money that was overdue. Outside class, I coach younger students in spoken English. I enjoy explaining ideas simply, and I think that will help me in a client-facing role like this one.',
        '[Wait for the next question.]',
        '# Why do you want to work with us?',
        'I have followed your company for some time, and I like that you work with small businesses, not just large ones. Small firms often struggle with cash flow, and I have seen that problem up close. I want to learn from a team that solves it well. I also noticed that you train new staff in analytics, and that is exactly the skill I want to grow in the next three years.',
        '[Wait for the next question.]',
        '# Tell me about a challenge you faced.',
        'During my internship, two months of invoices were missing just before an audit. I could have waited for someone else to fix it, but I offered to help. I went through the emails and bank statements one by one, matched each payment, and listed the gaps for my manager. We finished two days before the deadline. I learned to stay calm, break a big problem into small steps, and ask for help early.'
      ].join('\n')
    },
    {
      id: 'placement', mark: '1', title: 'Placement self-introduction',
      blurb: 'A one-minute introduction for a campus placement interview.',
      wpm: 130, sec: 60, longPause: 1.5,
      guide: 'You usually get about a minute, so aim for about 130 words a minute. Say your name clearly, slow down a little for the important facts, and finish on a confident line rather than trailing off.',
      script: [
        'Good morning. My name is Ananya Nair, and I am a final year student of computer science.',
        'I enjoy building things that people actually use. In my second year, I made a small app that helps our college canteen take orders in advance, and about four hundred students use it every week.',
        'Last summer, I interned at a software company in Kochi, where I tested a payments feature and found three bugs before release.',
        'I am also the secretary of our coding club. That role taught me to plan events, manage a team of twelve, and meet deadlines.',
        'My strengths are patience, curiosity, and clear communication. I am looking for a role where I can keep learning and contribute from the first day.',
        'Thank you.'
      ].join('\n')
    },
    {
      id: 'pitch', mark: '₹', title: 'Business pitch to investors',
      blurb: 'A two-minute startup pitch: problem, solution, market and the ask.',
      wpm: 140, sec: 120, longPause: 1.5,
      guide: 'A pitch is short, so every second counts. Keep a lively pace, about 140 words a minute, but slow down and pause after your key numbers so they sink in. End with a clear ask.',
      script: [
        '# The problem',
        'Every morning, thousands of small grocery shops across Kerala throw away fresh vegetables. Not because nobody wants them, but because the shop owner guessed wrong about how much to buy. A typical shop loses about eight percent of its stock this way. That is money the owner never gets back.',
        '# Our solution',
        'FreshCount is a simple phone app that tells a shop owner how much to order each day. It learns from their own sales, the weather, and local festivals, and it works in Malayalam and English. There is nothing to install in the shop and no training needed. Each evening, the owner gets one short message: buy this much of each item tomorrow. If they disagree, they change the number with a tap, and the app learns from that too.',
        '# Traction',
        'We tested FreshCount with forty shops in Kottayam for six months. On average, waste fell from eight percent to three percent. Thirty-four of those shops now pay us one hundred and ninety-nine rupees a month, and eleven more joined through word of mouth.',
        '# The team',
        'I spent six years running my family’s grocery shop, so I know this problem from the inside. My co-founder, Meera, built the forecasting model, and she has worked on demand planning for a large retail chain. Between us, we understand both the shop counter and the data.',
        '# The market and the ask',
        'There are more than one lakh small grocers in Kerala alone, and the same problem exists across South India. We are raising forty lakh rupees to build a sales team, add Tamil and Kannada, and reach two thousand paying shops in eighteen months.',
        'We would love you to join us. Thank you.'
      ].join('\n')
    },
    {
      id: 'news', mark: 'N', title: 'News bulletin',
      blurb: 'Read a short bulletin at a steady newsreader’s pace.',
      wpm: 160, sec: 75, longPause: 1.2,
      guide: 'Newsreaders keep a brisk, even pace of around 160 words a minute, with short pauses between stories and no long gaps. Keep your volume steady to the end of each sentence. These stories are invented for practice.',
      script: [
        'Good evening. Here are the main stories this hour.',
        'The state transport department will start forty new electric buses on city routes from next Monday. Officials say the buses will run every fifteen minutes during peak hours, and fares will stay the same as on ordinary buses.',
        'Heavy rain is likely in the northern districts over the next two days. The weather office has asked fishermen not to go to sea until Friday, and schools in low-lying areas will remain closed tomorrow.',
        'In business news, the price of natural rubber rose for the third week in a row, closing at one hundred and eighty-six rupees a kilogram. Traders say demand from tyre makers has picked up ahead of the festival season.',
        'A team of engineering students from a government college has won first place at a national robotics contest in Pune. Their robot sorts plastic waste from household garbage and was built for under twenty thousand rupees.',
        'And finally, the district library will stay open until nine at night during the exam season, to give students a quiet place to study.',
        'That is the news for now. Thank you for listening.'
      ].join('\n')
    },
    {
      id: 'seminar', mark: 'S', title: 'Seminar presentation',
      blurb: 'A student presents a project: aim, method, results and conclusion.',
      wpm: 130, sec: 130, longPause: 2.0,
      guide: 'In a seminar the audience is learning something new, so go a little slower, about 130 words a minute. Pause after each section and after each result. A pause of a second or two while you change slides is fine.',
      script: [
        '# Introduction',
        'Good afternoon, everyone. Our project is about rainwater harvesting on our own campus. Every summer, our college buys water from tanker lorries for about three months. We wanted to find out whether the rain that falls on our roofs could reduce that cost.',
        '[Next slide]',
        '# Method',
        'First, we measured the roof area of the four main buildings, using the building plans and a measuring tape. The total came to about six thousand square metres. Next, we collected rainfall data for the last ten years from the nearest weather station. Finally, we recorded how much water the college uses each day, by reading the main meter every morning for six weeks.',
        '[Next slide]',
        '# Results',
        'Our area receives about three thousand millimetres of rain a year. If we collect even seventy percent of the rain that falls on these roofs, we could store more than twelve million litres in a year. The college uses about sixty thousand litres a day. So in theory, the roofs alone could meet our needs for most of the year. The real limit is storage. A tank large enough for the dry months would be expensive, so we looked at a smaller tank combined with recharging the two existing wells.',
        '[Next slide]',
        '# Conclusion',
        'With a tank of five lakh litres and well recharge, we estimate the college could stop buying tanker water in most years. The cost would be paid back in about four years. We have shared this report with the college office, and we hope it will be considered in next year’s budget.',
        'Thank you. We are happy to take your questions.'
      ].join('\n')
    },
    {
      id: 'call', mark: '☎', title: 'Customer call',
      blurb: 'A call centre greeting, a polite reply and a clear close.',
      wpm: 150, sec: 80, longPause: 1.5,
      guide: 'On a call, the customer only has your voice. Smile as you speak, keep a friendly pace of about 150 words a minute, and slow down for anything they must note, such as a date or a number. The cues mark where the customer speaks; a pause there is expected.',
      script: [
        'Good morning, thank you for calling HomeMart. My name is Rahul. How may I help you today?',
        '[Customer: My order was supposed to arrive yesterday, but it has not come.]',
        'I am sorry to hear that, and I understand how frustrating it is to wait. Let me check that for you right away. May I have your order number, please?',
        '[Customer gives the order number.]',
        'Thank you. I can see your order for a mixer grinder. It left our warehouse on Monday, but the courier was delayed by the heavy rain. The good news is that it is now at your local delivery centre, and it will reach you by six this evening.',
        '[Customer: Will I be charged extra for the delay?]',
        'Not at all. There is no extra charge, and because of the delay, I have added a fifty rupee voucher to your account for your next order. You will receive a text message with the details in a few minutes.',
        '[Customer: Okay, thank you.]',
        'You are welcome. Is there anything else I can help you with today? Thank you for shopping with HomeMart, and have a lovely day.'
      ].join('\n')
    },
    {
      id: 'custom', mark: '+', title: 'Your own speech',
      blurb: 'Paste any script, or speak freely without one.',
      wpm: 140, sec: 120, longPause: 1.5,
      guide: '',
      script: ''
    }
  ];

  var DEFAULTS = { wpm: 140, sec: 120, longPause: 1.5, prompter: { mode: 'steady', size: 34, mirror: false, countdown: 3, record: true }, sens: 1 };

  root.SEData = { TEMPLATES: TEMPLATES, DEFAULTS: DEFAULTS };
})(typeof self !== 'undefined' ? self : this);
