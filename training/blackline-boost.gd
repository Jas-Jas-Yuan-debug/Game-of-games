# Run in the patched Blackline Godot project. Only boost timing varies.
extends SceneTree

class FixedPilot extends "res://pilot.gd":
	var threshold=20
	func boost_now(g,_cars)->bool:
		return g.event.challenge.state.charge>=threshold

const RATES=[30,45,50,60,75,90,100,120,144,165,240]

func _initialize():
	call_deferred("run")

func run():
	var failed=false
	for event in ["startSprint","startKnock"]:
		for threshold in [20,100,0]:
			var total=0.0
			var charges=[]
			var name=str(threshold)+"%" if threshold else "adaptive"
			for fps in RATES:
				var g=load("res://main.tscn").instantiate()
				g.persistence=false
				root.add_child(g)
				g.set_process(false)
				if threshold:
					g.pilot=FixedPilot.new()
					g.pilot.threshold=threshold
				g.action(event)
				g.action("pilot")
				var state=g.event.challenge.state
				var casts=[]
				for tick in range(100*fps):
					if g.page!="race": break
					var before=state.charge
					g.tick_race(1.0/fps,0,false)
					if before>=20 and state.burst>0 and state.charge==0:
						casts.append(snappedf(before,0.01))
				charges.append_array(casts)
				total+=g.event.clock
				print("%s %s %d Hz %.3f s boosts %s" % [event,name,fps,g.event.clock,casts])
				var finished=g.page=="eventResult" and absf(g.distance_m-g.event.length_m())<.01
				var won=state.result=="KNOCKOUT WIN" if event=="startKnock" else g.event.clock<g.event.mika.back()[0]
				if not finished or not won or g.lives!=g.rules.baseLives or casts.is_empty():
					push_error("Race did not finish cleanly with boost")
					failed=true
				g.free()
			print("%s %s mean %.3f s" % [event,name,total/RATES.size()])
			if threshold==0 and not charges.has(20.0 if event=="startKnock" else 100.0):
				push_error("Missing expected adaptive boost timing")
				failed=true
	quit(1 if failed else 0)
