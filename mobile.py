"""Allow a paired handset to act only for its employee in its clock."""
import threading
import pairing

store=pairing.Pairing()
gate=threading.Lock()

def restrict(body, uid):
    if type(body.get('id')) is not int or body['id']!=uid:
        raise PermissionError()
    action=body.get('action')
    common={'action','rev','id'}
    allowed={'train':{'lesson','answer'}, 'start':{'post'}, 'pause':set(),
             'resume':set(), 'finish':set(), 'schedule':{'who','available','limit'}}
    if not isinstance(action,str) or action not in allowed or set(body)-common-allowed[action]:
        raise PermissionError()
    if action=='schedule' and (type(body.get('who')) is not int or body['who']!=uid):
        raise PermissionError()

def view(s, uid):
    # The employee client uses the desktop renderer. Keep only the user's entry.
    personal={key:s[key] for key in ('now','base','rev','room')}
    personal.update(
        uid=uid,
        staff=[person if person['id']==uid else None for person in s['staff']],
        plan=[pid if pid==uid else None for pid in s['plan']],
        logs=[row for row in s['logs'] if row['id']==uid],
        locked=[i for i in s['locked'] if s['plan'][i]==uid])
    return personal
