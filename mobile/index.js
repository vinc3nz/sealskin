import write_blob from 'capacitor-blob-writer';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { FileOpener } from '@capawesome-team/capacitor-file-opener';
import { App } from '@capacitor/app';

console.log("Mobile shell loaded");

function isLauncherLocation(href = '') {
    return /\/popup(?:-(?:phone|tablet))?\.html(?:[?#]|$)/.test(href);
}

App.addListener('backButton', () => {
    const iframe = document.getElementById('app-frame');
    
    if (iframe) {
        const href = iframe.dataset.currentUrl || iframe.src;
        
        if (isLauncherLocation(href)) {
            App.exitApp();
        } else {
            iframe.src = 'popup.html';
            iframe.dataset.currentUrl = 'popup.html';
        }
    } else {
        App.exitApp();
    }
});

window.handleMobileDownload = async (blob, filename) => {
    try {
        await write_blob({
            path: filename,
            directory: Directory.Cache,
            blob: blob,
            recursive: true
        });

        const uriResult = await Filesystem.getUri({
            path: filename,
            directory: Directory.Cache
        });

        await FileOpener.openFile({
            path: uriResult.uri
        });

        return true;
    } catch (error) {
        console.error(error);
        throw error;
    }
};
