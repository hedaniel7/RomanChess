# Die Leute aus Rodin: Maßstab und Eigenheiten. `head` = Höhe des Kopfgelenks in Metern, daraus folgt die Größe.
# hem = Saum, belt = Gürtel (Meter). stiff = Brustpanzer ab dieser Höhe, bleibt am Stück. long = Kleid bis zum Knöchel.
# gap = Trennlinie Ärmel/Robe (y, x), nur wo beides aneinanderklebt.
FIG = {
    'legionary':  dict(src='roman-pawn',         side='roman',  head=1.585, lo=33000, hem=.640, belt=1.045, stiff=1.09),
    'horseman':   dict(src='roman-rider',        side='roman',  head=1.585, lo=30000, hem=.695, belt=1.080),
    'eagle':      dict(src='roman-eagle-bearer', side='roman',  head=1.585, lo=34000, hem=.650, belt=1.095),
    'germanicus': dict(src='roman-germanicus',   side='roman',  head=1.600, lo=34000, hem=.675, belt=1.045, stiff=1.08),
    'agrippina':  dict(src='roman-agrippina',    side='roman',  head=1.500, lo=30000, hem=.105, belt=.970, stiff=1.08, long=True),
    'warrior':    dict(src='germanic-pawn',      side='german', head=1.600, lo=30000, hem=.675, belt=1.105),
    'rider':      dict(src='germanic-rider',     side='german', head=1.585, lo=30000, hem=.725, belt=1.095),
    'priest':     dict(src='germanic-priest',    side='german', head=1.560, lo=34000, hem=.110, belt=1.120, long=True, 
                       gap=[(.62, .224), (.72, .218), (.75, .221), (.78, .214), (.81, .207), (.86, .200), (.92, .193), (.96, .180), (1.0, .168), (1.04, .158), (1.08, .150), (1.13, .142)],
                       # Rodin hat die Finger der linken Hand verkehrt herum gezählt: wahrer Finger → Rodins Name, Handgelenk wie rechts
                       relabel={'LeftHandIndex': 'LeftHandRing', 'LeftHandRing': 'LeftHandIndex', 'LeftHandThumb': 'LeftHandPinky', 'LeftHandPinky': None}, pinky=(.243, .775, -.002), mirror=['Hand']),
    'arminius':   dict(src='germanic-arminius',  side='german', head=1.610, lo=32000, hem=.640, belt=1.135),
    'thusnelda':  dict(src='germanic-thusnelda', side='german', head=1.500, lo=30000, hem=.110, belt=1.120, long=True),
}
