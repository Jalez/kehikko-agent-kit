import { FOOT, WORKING } from './footer.js';
/** The page's answer to a press on its footer (protocol 2.38.0). */
export function footerPress(item, value, carried, at) {
    const { state } = at;
    if (item === FOOT.COPY_HERE) {
        if (!state.unconnected)
            return 'A conversation is connected here already.';
        at.copied(carried === 'copy' ? 'yes' : 'failed');
        return true;
    }
    if (item === FOOT.DISMISS_DISCONNECTED) {
        if (!state.disconnected)
            return 'There is nothing to dismiss.';
        at.dismissDisconnected();
        return true;
    }
    if (item === FOOT.COMPACT || item === FOOT.CLEAR) {
        const which = item === FOOT.COMPACT ? 'compact' : 'clear';
        if (!state.line || !at.view)
            return 'There is no session on screen.';
        if (at.ready)
            return `${which === 'compact' ? 'Compact' : 'Clear'} waits: ${at.ready}`;
        if (!at.command(which))
            return 'The session’s connection is not open; nothing was sent.';
        at.said(which === 'compact' ? at.compactSent : 'Clear sent: a new conversation starts here.');
        return true;
    }
    if (item === FOOT.RESTART_MOVED) {
        if (!state.moved)
            return 'The folder is not renamed any more.';
        if (at.working)
            return WORKING;
        if (!at.canRestart)
            return 'There is no session here to restart.';
        at.restartMoved();
        return true;
    }
    if (item === FOOT.DISMISS_MOVED) {
        if (!at.view || !at.dismissMoved())
            return 'There is nothing to dismiss.';
        return true;
    }
    if (item === FOOT.RESTART_FOLDERS) {
        if (!state.folders)
            return 'The session has the folders set now already.';
        if (at.working)
            return WORKING;
        at.restartFolders();
        return true;
    }
    if (item === FOOT.RESTART_DOORS) {
        if (!state.doors)
            return 'The kehikko’s modules are the session’s already.';
        if (at.working)
            return WORKING;
        at.restartDoors();
        return true;
    }
    if (item === FOOT.RESUME) {
        if (!state.ended || !at.view)
            return 'There is no ended session to resume.';
        at.resume();
        return true;
    }
    if (item === FOOT.START_NEW) {
        if (!state.ended?.fresh)
            return 'There is nothing here that needs a new conversation.';
        at.startNew();
        return true;
    }
    if (item === FOOT.TRY_AGAIN) {
        if (!state.installFailed)
            return 'There is no failed install to try again.';
        at.tryAgain();
        return true;
    }
    if (item === FOOT.INSTALL_LOG) {
        if (!state.installFailed)
            return 'There is no failed install whose log to show.';
        if (typeof value !== 'boolean')
            return 'Say whether to show the log.';
        at.showLog(value);
        return true;
    }
    return 'That is not something here.';
}
/** The page's answer to a press on its header. */
export function headerPress(item, value, at) {
    const { ids, session } = at;
    const on = session !== null && at.rows.some((one) => one.id === session);
    if (item === ids.view && value === ids.fresh) {
        if (session === null)
            return true;
        at.openNew();
        return true;
    }
    if (item === ids.view && value === ids.disconnect) {
        /* Disconnect, from the chooser: off the record, then off the screen. Unconfirmed: it is kept. */
        if (!session || !on || !at.placed)
            return 'There is no conversation of this kehikko’s on screen to disconnect.';
        at.disconnect();
        return true;
    }
    if (item === ids.view) {
        if (typeof value !== 'string')
            return 'Choose one of this kehikko’s conversations.';
        if (value === session || (value === ids.notConnected && session === null))
            return true;
        if (!at.rows.some((one) => one.id === value))
            return 'That conversation is no longer connected to this kehikko.';
        at.open(value);
        return true;
    }
    const toggle = at.toggles.find((one) => one.id === item);
    if (toggle) {
        if (typeof value !== 'boolean' || !at.at || !at.canSet)
            return toggle.ask;
        at.set(toggle.id, value);
        return true;
    }
    if (item === ids.told) {
        if (!session || !on || !at.at || !at.canTell)
            return 'There is no conversation of this kehikko’s on screen.';
        at.tell(session);
        return true;
    }
    if (item === ids.makeOwn) {
        if (!session || !on || !at.at || !at.canAssign)
            return 'There is no conversation of this kehikko’s on screen to make its own.';
        at.makeOwn(session);
        return true;
    }
    return 'That is not something here.';
}
