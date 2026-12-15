package audit
import "testing"
func TestMapFieldRect(t *testing.T){x0,y0,x1,y1:=MapFieldRectToPagePoints(0,0,1000000,1000000,612,792);if x0!=0||y0!=0||x1!=612||y1!=792{t.Fatalf("unexpected points: %v %v %v %v",x0,y0,x1,y1)}}
