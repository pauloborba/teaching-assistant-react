
process.env.TS_NODE_PROJECT =
    process.env.TS_NODE_PROJECT || 'tsconfig.test.json';

const common = {
    requireModule: ['ts-node/register'],

    require: [
        'src/step-definitions/**/*.ts'
    ],

    formatOptions: {
        snippetInterface: 'async-await'
    },

    format: [
        'progress-bar',
        'json:reports/cucumber_report.json',
        'html:reports/cucumber_report.html'
    ]
};

const guiFeatures = [
    'src/features/student-management.feature',
    'src/features/auto_grade_gui.feature'
];

const serviceFeatures = [
    'src/features/server-student-management.feature',
    'src/features/server-cadastro-respostas.feature',
    'src/features/auto_grade_service.feature'
];

module.exports = {
    default: {
        ...common,
        paths: [...guiFeatures, ...serviceFeatures]
    },

    gui: {
        ...common,
        paths: guiFeatures
    },

    service: {
        ...common,
        paths: serviceFeatures
    },

    estudantes: {
        ...common,
        paths: [
            'src/features/student-management.feature',
            'src/features/server-student-management.feature'
        ]
    },

    correcao: {
        ...common,
        paths: [
            'src/features/auto_grade_gui.feature',
            'src/features/auto_grade_service.feature'
        ]
    },

    respostas: {
        ...common,
        paths: [
            'src/features/server-cadastro-respostas.feature'
        ]
    }
};
