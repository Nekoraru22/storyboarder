let i18n = require('i18next')
let i18nextBackend = require('i18next-fs-backend')
const { app } = process && process.type == 'renderer'
  ? require('@electron/remote')
  : require('electron')
const path = require('path')
const fs = require('fs')
const { initReactI18next } = require("react-i18next")
const {settings:config} = require('./language.config')

const loadPath = path.join(app.getAppPath(), 'src', 'js', 'locales')
const userDataPath = app.getPath('userData')

// NOTE: in the main process this module is loaded before `app.on('ready')`
// creates language-settings.json, so on the very first launch the settings
// are still empty. Don't rely on them to find the built-in languages.
const DEFAULT_LANGUAGE = 'en-US'

const getLoadPath = (lng, namespace) => {
    let builtInPath = path.join(loadPath, `${lng}.json`)
    let builtInLanguages = config.getSettingByKey("builtInLanguages") || []
    if(builtInLanguages.some((item) => item.fileName === lng) || fs.existsSync(builtInPath)) {
        return builtInPath
    } else {
        return path.join(userDataPath, "locales", `${lng}.json`)
    }
}

const i18nextOptions = {
 
    interpolation: {
        escapeValue: false
    },

    lng: config.getSettingByKey('selectedLanguage') || DEFAULT_LANGUAGE,
    react: {
        useSuspense: true,
        wait: false
    },
    fallbackLng:  config.getSettingByKey('defaultLanguage') || DEFAULT_LANGUAGE,
    backend: {
        loadPath: getLoadPath,

        jsonIdent: 2
    },
}

if(i18n.default) {
    i18n = i18n.default

}
if(i18nextBackend.default) {
    i18nextBackend = i18nextBackend.default
}
i18n.use(i18nextBackend).use(initReactI18next)

if(!i18n.isInitialized) {
    i18n.init(i18nextOptions)
}

module.exports = i18n