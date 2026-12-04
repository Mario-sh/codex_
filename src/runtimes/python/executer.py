# Exécute le code de l'élève comme s'il s'agissait du fichier main.py,
# ou une ligne tapée dans la console interactive (>>>).
# Les lignes internes à la plateforme sont retirées des messages d'erreur.
import codeop
import linecache
import sys
import traceback

_LDC_FICHIER = "main.py"
_LDC_CONSOLE = "<console>"
_ldc_espace_console = {"__name__": "__main__"}


def _ldc_memoriser(nom, code):
    linecache.cache[nom] = (len(code), None, code.splitlines(True), nom)


def _ldc_afficher_exception(e, fichier):
    tb = e.__traceback__
    while tb is not None and tb.tb_frame.f_code.co_filename != fichier:
        tb = tb.tb_next
    sys.stderr.write("".join(traceback.format_exception(type(e), e, tb)))


def _ldc_lancer(objet, espace, fichier):
    try:
        exec(objet, espace)
        return 0
    except SystemExit as e:
        if e.code is None:
            return 0
        if isinstance(e.code, int):
            # Comme un vrai processus, le code est ramené entre 0 et 255 : sys.exit(-1) donne 255.
            # Les valeurs négatives restent ainsi réservées aux codes internes (-1, -2, -3).
            return e.code % 256
        # sys.exit("message") : Python affiche le message sur la sortie d'erreur et renvoie 1.
        sys.stderr.write(f"{e.code}\n")
        return 1
    except KeyboardInterrupt:
        return -2
    except BaseException as e:
        _ldc_afficher_exception(e, fichier)
        return -1
    finally:
        sys.stdout.flush()
        sys.stderr.flush()


# Valeur renvoyée : code de sortie (entre 0 et 255), -1 si une exception a été levée,
# -2 si l'élève a arrêté le programme.
def _ldc_executer(code):
    _ldc_memoriser(_LDC_FICHIER, code)
    try:
        objet = compile(code, _LDC_FICHIER, "exec")
    except SyntaxError as e:
        sys.stderr.write("".join(traceback.format_exception_only(type(e), e)))
        sys.stderr.flush()
        return -1
    return _ldc_lancer(objet, {"__name__": "__main__"}, _LDC_FICHIER)


# Console interactive : comme _ldc_executer, plus -3 si l'instruction est
# incomplète (ex. « for i in range(3): ») et attend d'autres lignes.
def _ldc_console(source):
    _ldc_memoriser(_LDC_CONSOLE, source)
    try:
        objet = codeop.compile_command(source, _LDC_CONSOLE, "single")
    except (SyntaxError, OverflowError, ValueError) as e:
        sys.stderr.write("".join(traceback.format_exception_only(type(e), e)))
        sys.stderr.flush()
        return -1
    if objet is None:
        return -3
    return _ldc_lancer(objet, _ldc_espace_console, _LDC_CONSOLE)


def _ldc_console_vider():
    _ldc_espace_console.clear()
    _ldc_espace_console["__name__"] = "__main__"
