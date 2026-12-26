'use strict';

/**
 * Official Tarlac State University Client Satisfaction Measurement (CSM) Tool
 * Transcribed verbatim from official PDF:
 * https://irc.tsu.edu.ph/media/k52pqzox/client-satisfcatiuon-measurement-csm-form.pdf
 * Local source copy: private/source-assets/csm-form-official.pdf
 */
const CSM_FORM = Object.freeze({
  institution: 'TARLAC STATE UNIVERSITY',
  heading: 'HELP US SERVE YOU BETTER!',
  controlPrefix: 'TSU-CSM-',
  controlTemplate: 'TSU-CSM-202__-___',
  intro: 'This Client Satisfaction Measurement (CSM) Tool aims to track the customer experience of TSU’s clients. Your answers will help this office provide a better service. Personal information shared will be kept confidential.',
  clientTypeLabel: 'Client type',
  clientTypeLabelFil: 'Uri ng kliyente',
  clientTypes: Object.freeze([
    Object.freeze({
      value: 'student',
      label: 'Student',
      labelFil: 'Estudyante',
      hasCollege: true,
      collegeLabel: 'College',
      collegeLabelFil: 'kolehiyo'
    }),
    Object.freeze({
      value: 'internal',
      label: 'Internal',
      labelFil: 'Empleyado ng TSU'
    }),
    Object.freeze({
      value: 'business',
      label: 'Business',
      labelFil: 'Negosyo/Negosyante'
    }),
    Object.freeze({
      value: 'government',
      label: 'Government Agency',
      labelFil: 'Ahensya ng Pamahalaan'
    }),
    Object.freeze({
      value: 'alumni',
      label: 'TSU Alumni',
      labelFil: ''
    }),
    Object.freeze({
      value: 'others',
      label: 'Others',
      labelFil: '',
      hasSpecify: true
    })
  ]),
  sexLabel: 'Sex',
  sexLabelFil: 'Kasarian',
  sexOptions: Object.freeze([
    Object.freeze({ value: 'male', label: 'Male', labelFil: 'Lalake' }),
    Object.freeze({ value: 'female', label: 'Female', labelFil: 'Babae' })
  ]),
  ageLabel: 'Age',
  ageLabelFil: 'Edad',
  dateLabel: 'Date',
  dateLabelFil: 'Petsa',
  dateHint: 'mm / dd / yyyy',
  officeVisitedLabel: 'Office Visited',
  officeVisitedLabelFil: 'Binisitang opisina',
  serviceAvailedLabel: 'Service Availed',
  serviceAvailedLabelFil: 'Serbisyong naipagkaloob',
  ccInstructions: 'INSTRUCTIONS: Check mark (✔) your answer to the Citizen’s Charter (CC) questions. The Citizen’s Charter is an official document that reflects the services of a government agency/office including its requirements, fees, and processing times among others.',
  ccQuestions: Object.freeze([
    Object.freeze({
      id: 'cc1',
      code: 'CC1',
      prompt: 'Which of the following best describes your awareness of a CC?',
      promptFil: 'Alin sa mga sumusunod ang pinakamainam na naglalarawan sa iyong kamalayan sa isang CC?',
      required: true,
      options: Object.freeze([
        Object.freeze({
          value: '1',
          label: '1. I know what a CC is and I saw this office’s CC.',
          labelFil: 'Alam ko kung ano ang CC at nakita ko ang CC ng tanggapang ito.'
        }),
        Object.freeze({
          value: '2',
          label: '2. I know what a CC is but I did NOT see this office’s CC.',
          labelFil: 'Alam ko kung ano ang CC pero HINDI ko nakita ang CC ng opisinang ito.'
        }),
        Object.freeze({
          value: '3',
          label: '3. I learned of the CC only when I saw this office’s CC.',
          labelFil: 'Nalaman ko lamang ang CC nang nakita ko ang CC ng opisina na ito.'
        }),
        Object.freeze({
          value: '4',
          label: '4. I do not know what a CC is and I did not see one in this office.',
          labelFil: 'Hindi ko alam kung ano ang isang CC at HINDI ko nakita ang CC ng opisinang ito.'
        })
      ])
    }),
    Object.freeze({
      id: 'cc2',
      code: 'CC2',
      prompt: 'If aware of CC, would you say that the CC of this office was..',
      promptFil: 'Kung may kamalayan ka tungkol sa CC, sasabihin mo ba na ang CC ng opisina na ito ay..',
      conditionalOnCc1: Object.freeze(['1', '2', '3']),
      options: Object.freeze([
        Object.freeze({ value: '1', label: '1. Easy to see', labelFil: 'Madaling makita' }),
        Object.freeze({ value: '2', label: '2. Somewhat easy to see', labelFil: 'Medyo madaling makita' }),
        Object.freeze({ value: '3', label: '3. Difficult to see', labelFil: 'Mahirap hanapin' }),
        Object.freeze({ value: '4', label: '4. Not visible at all', labelFil: 'Hindi nakikita' }),
        Object.freeze({ value: '5', label: '5. N/A', labelFil: 'Hindi naaangkop' })
      ])
    }),
    Object.freeze({
      id: 'cc3',
      code: 'CC3',
      prompt: 'If aware of CC (answered codes 1-3 in CC1), how much did the CC help you in your transaction?',
      promptFil: 'Kung may kamalayan na tungkol sa CC, gaano nakatulong ang CC sa iyong transaksyon?',
      conditionalOnCc1: Object.freeze(['1', '2', '3']),
      options: Object.freeze([
        Object.freeze({ value: '1', label: '1. Helped very much', labelFil: 'Nakatulong nang husto' }),
        Object.freeze({ value: '2', label: '2. Somewhat helped', labelFil: 'Medyo nakatulong' }),
        Object.freeze({ value: '3', label: '3. Did not help', labelFil: 'Walang naitulong' }),
        Object.freeze({ value: '4', label: '4. N/A', labelFil: 'Hindi naaangkop' })
      ])
    })
  ]),
  sqdInstructions: 'Please put a check mark (✔) on the column that best corresponds to your answer.',
  sqdHeading: 'Service Quality Dimensions',
  sqdScale: Object.freeze([
    Object.freeze({ value: '1', code: '1', label: 'Strongly Disagree', labelFil: 'Labis na Hindi Sumasang-ayon' }),
    Object.freeze({ value: '2', code: '2', label: 'Disagree', labelFil: 'Hindi Sang-ayon' }),
    Object.freeze({ value: '3', code: '3', label: 'Neither Agree nor Disagree', labelFil: 'Hindi Makapili' }),
    Object.freeze({ value: '4', code: '4', label: 'Agree', labelFil: 'Sang-ayon' }),
    Object.freeze({ value: '5', code: '5', label: 'Strongly Agree', labelFil: 'Labis na Sumasang-ayon' }),
    Object.freeze({ value: 'na', code: 'N/A', label: 'Not Applicable', labelFil: 'Hindi Angkop' })
  ]),
  sqdQuestions: Object.freeze([
    Object.freeze({
      id: 'sqd0',
      code: 'SQD0',
      prompt: 'I am satisfied with the service that I availed.',
      promptFil: 'Nasiyahan ako sa serbisyo na aking natanggap sa napuntahan na opisina.'
    }),
    Object.freeze({
      id: 'sqd1',
      code: 'SQD1',
      prompt: 'I spent a reasonable amount of time for my transaction.',
      promptFil: 'Makatwiran ang oras na aking ginugol para sa aking transaksyon.'
    }),
    Object.freeze({
      id: 'sqd2',
      code: 'SQD2',
      prompt: 'The office followed the transaction’s requirements and steps based on the information provided in their Citizens Charter.',
      promptFil: 'Tinugunan ng opisina ang aking transakyon alinsunod sa kanilang Citizen’s Charter.'
    }),
    Object.freeze({
      id: 'sqd3',
      code: 'SQD3',
      prompt: 'The steps (including payment) I needed to do for my transaction were easy and simple.',
      promptFil: 'Ang mga hakbang (kabilang ang pagbabayad) na kailangan kong gawin para sa aking transaksyon ay madali at simple.'
    }),
    Object.freeze({
      id: 'sqd4',
      code: 'SQD4',
      prompt: 'I easily found information about my transaction from the office or its website.',
      promptFil: 'Ang mga kailangang impormasyon tungkol sa aking transaksyon ay kaagad kong nakita sa opisina o sa TSU website.'
    }),
    Object.freeze({
      id: 'sqd5',
      code: 'SQD5',
      prompt: 'The amount I paid for my transaction is value for money.',
      promptFil: 'Ang halagang ibinayad ay akma sa serbisyong natamo.'
    }),
    Object.freeze({
      id: 'sqd6',
      code: 'SQD6',
      prompt: 'I feel the office was fair to everyone or “walang palakasan” during my transaction.',
      promptFil: 'Pakiramdam ko ay patas ang opisina sa lahat, o “walang palakasan”, sa aking transakyon.'
    }),
    Object.freeze({
      id: 'sqd7',
      code: 'SQD7',
      prompt: 'I was treated courteously by the staff, and (if asked for help) the staff was helpful.',
      promptFil: 'Magalang akong trinato ng mga tauhan, at (kung sakali ako ay humingi ng tulong) alam ko na sila ay handang tumulong sa akin.'
    }),
    Object.freeze({
      id: 'sqd8',
      code: 'SQD8',
      prompt: 'I got what I needed from the government office, or (if denied) denial of request was sufficiently explained to me.',
      promptFil: 'Nakuha ko ang kinakailangan ko mula sa tanggapan ng gobyerno, kung tinanggihan man, ito ay sapat na ipinaliwanag sa akin.'
    })
  ]),
  suggestionsLabel: 'Suggestions on how we can further improve our services',
  suggestionsLabelFil: 'Mga suhestiyon kung paano pa mapapabuti pa ang aming mga serbisyo',
  emailLabel: 'Email address (opsyonal)',
  thankYou: 'THANK YOU!'
});

module.exports = { CSM_FORM };
