package audit
func MapFieldRectToPagePoints(x0,y0,x1,y1 uint32,width,height float64)(float64,float64,float64,float64){
 return width*float64(x0)/1_000_000,height*float64(y0)/1_000_000,width*float64(x1)/1_000_000,height*float64(y1)/1_000_000
}
